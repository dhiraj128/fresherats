'use client';

export type FaceFocusState =
  | 'initializing'
  | 'centered'
  | 'away'
  | 'missing'
  | 'multiple'
  | 'hardware_only';

export type VisionMode = 'mediapipe' | 'browser_face_detector' | 'hardware_only';

export interface VisionEngine {
  mode: VisionMode;
  detect: (video: HTMLVideoElement, timestampMs: number) => FaceFocusState;
  dispose: () => void;
}

interface LandmarkerLike {
  detectForVideo: (
    video: HTMLVideoElement,
    timestamp: number
  ) => {
    faceLandmarks?: Array<Array<{ x: number; y: number; z: number }>>;
    facialTransformationMatrixes?: Array<{ data: Float32Array | number[] }>;
  };
  close: () => void;
}

interface NativeFaceDetectorLike {
  detect: (video: HTMLVideoElement) => Promise<Array<{ boundingBox: DOMRectReadOnly }>>;
}

const MEDIAPIPE_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const FACE_LANDMARKER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

function estimateHeadTurnFromLandmarks(
  landmarks: Array<{ x: number; y: number; z: number }>
): { isLookingAway: boolean } {
  const nose = landmarks[1];
  const leftCheek = landmarks[234];
  const rightCheek = landmarks[454];
  const forehead = landmarks[10];
  const chin = landmarks[152];
  if (!nose || !leftCheek || !rightCheek || !forehead || !chin) {
    return { isLookingAway: false };
  }

  const faceWidth = Math.max(0.001, Math.abs(rightCheek.x - leftCheek.x));
  const faceHeight = Math.max(0.001, Math.abs(chin.y - forehead.y));
  const centerX = (leftCheek.x + rightCheek.x) / 2;
  const centerY = (forehead.y + chin.y) / 2;

  const yawOffset = Math.abs(nose.x - centerX) / faceWidth;
  const pitchOffset = Math.abs(nose.y - centerY) / faceHeight;

  // Threshold tuned to avoid false positives from minor natural nodding
  return {
    isLookingAway: yawOffset > 0.24 || pitchOffset > 0.25,
  };
}

function estimateHeadTurnFromMatrix(data: Float32Array | number[]): { isLookingAway: boolean } {
  if (data.length < 11) return { isLookingAway: false };
  // Column-major 4x4 rotation matrix
  const r02 = data[8];
  const r12 = data[9];
  const r22 = data[10];
  const yawDeg = Math.abs((Math.atan2(r02, r22) * 180) / Math.PI);
  const pitchDeg = Math.abs((Math.atan2(-r12, Math.hypot(r02, r22)) * 180) / Math.PI);
  return {
    isLookingAway: yawDeg > 24 || pitchDeg > 22,
  };
}

/**
 * Loads lightweight client-side face & gaze presence tracking.
 * Runs 100% locally in the browser — zero video frames leave the device.
 * Gracefully degrades to hardware_only if WebGL/CDN/FaceDetector is unavailable.
 */
export async function createProctoringVisionEngine(): Promise<VisionEngine> {
  // 1. Primary: @mediapipe/tasks-vision FaceLandmarker (GPU → CPU fallback)
  try {
    const mp = await import('@mediapipe/tasks-vision');
    const vision = await mp.FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);

    let landmarker: LandmarkerLike | null = null;
    for (const delegate of ['GPU', 'CPU'] as const) {
      try {
        landmarker = (await mp.FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: FACE_LANDMARKER_MODEL_URL,
            delegate,
          },
          runningMode: 'VIDEO',
          numFaces: 3,
          outputFacialTransformationMatrixes: true,
        })) as unknown as LandmarkerLike;
        break;
      } catch {
        landmarker = null;
      }
    }

    if (landmarker) {
      const engine = landmarker;
      return {
        mode: 'mediapipe',
        detect: (video: HTMLVideoElement, timestampMs: number): FaceFocusState => {
          if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
            return 'initializing';
          }
          try {
            const res = engine.detectForVideo(video, timestampMs);
            const faces = res.faceLandmarks ?? [];
            if (faces.length === 0) return 'missing';
            if (faces.length > 1) return 'multiple';

            const mat = res.facialTransformationMatrixes?.[0]?.data;
            const gaze = mat
              ? estimateHeadTurnFromMatrix(mat)
              : estimateHeadTurnFromLandmarks(faces[0]);
            return gaze.isLookingAway ? 'away' : 'centered';
          } catch {
            return 'hardware_only';
          }
        },
        dispose: () => {
          try {
            engine.close();
          } catch {
            // Ignore cleanup error
          }
        },
      };
    }
  } catch {
    // MediaPipe CDN/WASM unavailable — fall through gracefully
  }

  // 2. Fallback: native browser FaceDetector API if supported
  const win = window as unknown as {
    FaceDetector?: new (opts?: { maxDetectedFaces?: number; fastMode?: boolean }) => NativeFaceDetectorLike;
  };
  if (typeof win.FaceDetector === 'function') {
    try {
      const detector = new win.FaceDetector({ maxDetectedFaces: 3, fastMode: true });
      let lastState: FaceFocusState = 'centered';
      let inFlight = false;
      return {
        mode: 'browser_face_detector',
        detect: (video: HTMLVideoElement): FaceFocusState => {
          if (video.readyState < 2 || video.videoWidth === 0) return 'initializing';
          if (!inFlight) {
            inFlight = true;
            detector
              .detect(video)
              .then((faces) => {
                if (faces.length === 0) lastState = 'missing';
                else if (faces.length > 1) lastState = 'multiple';
                else lastState = 'centered';
              })
              .catch(() => {
                lastState = 'hardware_only';
              })
              .finally(() => {
                inFlight = false;
              });
          }
          return lastState;
        },
        dispose: () => {},
      };
    } catch {
      // Fall through
    }
  }

  // 3. Headless / restricted browser fallback (still tracks fullscreen, tab switch, blur, copy/paste, camera stream)
  return {
    mode: 'hardware_only',
    detect: () => 'hardware_only',
    dispose: () => {},
  };
}
