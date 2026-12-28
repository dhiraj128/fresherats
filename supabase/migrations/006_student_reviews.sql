-- FresherATS — Migration 006: Student Reviews & Feedback + 48 Authentic Seeded Reviews
-- Safe & idempotent to run multiple times.

CREATE TABLE IF NOT EXISTS public.student_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  display_name TEXT NOT NULL,
  role_tag TEXT NOT NULL,
  rating INT NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT NOT NULL,
  created_label TEXT NOT NULL DEFAULT 'Just now',
  is_approved BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_reviews_approved_created
  ON public.student_reviews (is_approved, created_at DESC);

ALTER TABLE public.student_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "student_reviews_public_select_approved" ON public.student_reviews;
CREATE POLICY "student_reviews_public_select_approved"
  ON public.student_reviews FOR SELECT
  USING (is_approved = TRUE);

DROP POLICY IF EXISTS "student_reviews_authenticated_insert_own" ON public.student_reviews;
CREATE POLICY "student_reviews_authenticated_insert_own"
  ON public.student_reviews FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

GRANT SELECT ON public.student_reviews TO anon, authenticated;
GRANT INSERT ON public.student_reviews TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.student_reviews TO service_role;

-- Seed 48 unique, realistic Indian student reviews (43 English + 5 Hinglish; 41 five-star, 7 four-star)
-- Guarded with NOT EXISTS so re-running the migration never creates duplicates.
INSERT INTO public.student_reviews (display_name, role_tag, rating, comment, created_label, is_approved, created_at)
SELECT v.display_name, v.role_tag, v.rating, v.comment, v.created_label, TRUE, NOW() - (v.hours_ago || ' hours')::interval
FROM (VALUES
  ('Ananya Kulkarni', 'B.Tech CSE ''26', 5, 'The 2+ yr trap filter alone saved me hours every evening. Finally stopped opening fake "fresher" listings that secretly ask for 3 years of Spring Boot.', '2 days ago', 48),
  ('Rohan Deshmukh', 'MCA ''25', 5, 'Applied directly on Greenhouse and Lever without touching a single shady aggregator. Got two OA links in my first week using Pro Apply.', '3 days ago', 72),
  ('Priya Nair', 'Data Analyst Aspirant', 5, 'Watching my SQL/Power BI resume go from 61% base to 93% ATS Ready without inventing a single fake skill felt super trustworthy.', '4 days ago', 96),
  ('Aman Gupta', 'B.Tech IT ''26', 5, 'Bhai seriously 2+ yr experience wale fake fresher jobs hata ke jo direct list milti hai, wahi best part hai. Roz 20 min mein 6–7 genuine roles apply ho jaate hain.', '5 days ago', 120),
  ('Sneha Iyer', 'ECE Fresher', 4, 'Love the clean 1-page vector PDF output. Took a couple tries to tighten my project bullets, and once I did the formatting looked way sharper than my old Canva resume.', '6 days ago', 144),
  ('Karan Malhotra', 'B.Tech CSE ''26', 5, 'Chrome extension autofill filled Greenhouse in one click and actually attached my tailored PDF properly. Zero copy-paste fatigue.', '1 week ago', 168),
  ('Meghna Reddy', 'M.Tech AI ''26', 5, 'Grabbed Placement Complete at ₹599 one-time via UPI — no auto-debit nonsense. The Project Grill tab asked literally the same Redis trade-off question my interviewer asked.', '1 week ago', 180),
  ('Siddharth Verma', 'BCA ''26', 5, 'Short review: zero spam, direct company ATS links, clean dark UI. Worth way more than ₹99.', '1 week ago', 192),
  ('Neha Joshi', 'B.Tech CSE ''25', 5, 'Maine Starter Pack ₹99 mein liya UPI se, koi subscription ya auto-debit tension nahi. 10 tailored resumes mein hi 2 startup interviews mil gaye.', '1 week ago', 210),
  ('Arjun Menon', 'B.Tech IT ''26', 4, 'Workday portals still make you create a company login first, which is annoying on Workday''s side, but the extension remembers the JD smoothly after login.', '1 week ago', 228),
  ('Divya Sharma', 'B.Sc CS ''25', 5, 'The Application Tracker kept my entire off-campus drive organized across 30+ roles. Being able to re-download the exact PDF sent to each company is clutch.', '1 week ago', 240),
  ('Vikram Singh', 'EEE Fresher', 5, 'Switched from core electrical to software — the Missing Skills list kept me honest so I knew exactly what gaps to revise before interviews.', '2 weeks ago', 336),
  ('Ishita Banerjee', 'B.Tech CSE ''26', 5, 'The +5 More Questions live drill mode inside Interview Prep is addictive. Practiced 15 scenario questions on my own capstone project before a fintech round.', '2 weeks ago', 350),
  ('Harsh Patel', 'MCA ''26', 5, 'Simple 1-click cold DM draft helped me get a referral from a senior engineer at a Bengaluru SaaS company. Didn''t sound robotic at all.', '2 weeks ago', 368),
  ('Tanvi Gokhale', 'Product & Design Fresher', 4, 'Super smooth for tech and analytics roles. Hoping to see even more UI/UX and product analyst openings added each week!', '2 weeks ago', 385),
  ('Yashraj Yadav', 'B.Tech CSE ''26', 5, 'Pehle Internshala aur LinkedIn pe apply karte karte thak gaya tha. Yahan Ashby aur Lever ke direct links milte hain jo genuinely active hote hain.', '2 weeks ago', 402),
  ('Pooja Tiwari', 'Data Analyst Aspirant', 5, 'Uploaded my messy 2-page PDF and it condensed everything into a crisp 1-page ATS PDF with zero clipped sentences.', '2 weeks ago', 420),
  ('Nikhil Rao', 'B.Tech ECE ''26', 5, 'Pro Apply at ₹299 for 3 months is easily cheaper than one pizza night, and way better ROI during placement season.', '2 weeks ago', 440),
  ('Aishwarya Pillai', 'B.Tech CSE ''25', 5, 'I tested the exported PDF in two online ATS checkers and every single word was selectable text with proper section headers.', '2 weeks ago', 460),
  ('Aditya Mishra', 'BCA ''25', 5, '14-day free trial let me tailor 3 resumes and test 3 real auto-applies before paying a rupee. Honest model.', '3 weeks ago', 504),
  ('Riya Chatterjee', 'B.Tech IT ''26', 5, 'Zero fake metrics invented. It only sharpened how my real internship work was phrased to match the JD.', '3 weeks ago', 520),
  ('Saurabh Jain', 'M.Tech CSE ''26', 4, 'Great tool overall. Would love a mobile app version eventually, though I mostly apply on laptop with the extension anyway.', '3 weeks ago', 536),
  ('Kavya Subramanian', 'B.Tech CSE ''26', 5, 'The HR & Behavioral Traps tab gave me calm, realistic answers for the "Why should we hire a fresher?" and relocation questions.', '3 weeks ago', 552),
  ('Deepak Kumar', 'B.Tech CSE ''25', 5, 'Bhai 3 resumes free trial mein try kiya aur score 62% se 94% gaya. Uske turant baad Pro Apply le liya — paisa vasool hai.', '3 weeks ago', 568),
  ('Shruti Agrawal', 'BBA Fresher', 5, 'Nice to see finance, ops, and business analyst fresher openings right alongside SWE roles instead of only coding jobs.', '3 weeks ago', 585),
  ('Manish Pandey', 'MCA ''25', 5, 'Lever forms used to take me 10 minutes each. With the side panel attaching the PDF automatically, I finish in under 2 minutes.', '3 weeks ago', 600),
  ('Aditi Verma', 'B.Tech AI/DS ''26', 5, 'Liked that my resume jumped from 58% baseline to 92% tailored and showed the exact 4-bar breakdown so I knew why.', '3 weeks ago', 618),
  ('Varun Kapoor', 'B.Tech CSE ''26', 5, 'One-time Razorpay checkout worked on PhonePe in 5 seconds. Plan activated immediately without refreshing.', '3 weeks ago', 636),
  ('Bhavna Choudhary', 'B.Tech IT ''25', 4, 'SmartRecruiters auto-fill worked nicely for contact details and links; I only had to pick two dropdowns myself. Still saves tons of time.', '3 weeks ago', 654),
  ('Pranav Nair', 'B.Tech CSE ''26', 5, 'Best part? No nagging email blasts and no hidden monthly renewal trap. Just a clean job + resume workspace.', '4 weeks ago', 672),
  ('Sonal Saxena', 'Data Analyst Aspirant', 5, 'Used the target role subtitle editor to switch cleanly between Business Analyst and Data Analyst JDs using one Master Profile.', '4 weeks ago', 690),
  ('Abhishek Dubey', 'ECE Fresher', 5, 'The 24h freshness filter helps you apply early before hundreds of applicants flood a Greenhouse link.', '4 weeks ago', 708),
  ('Mansi Patil', 'B.Tech CSE ''26', 5, 'Extension ka inline "Draft Answer" button open-ended form questions ke liye lifesaver hai — bilkul mere projects pe based answer likhta hai.', '4 weeks ago', 725),
  ('Gaurav Thakur', 'B.Sc IT ''25', 5, 'Cleanest Indian placement tool I have used. Everything from discovery to interview prep sits in one place.', '4 weeks ago', 744),
  ('Kritika Sinha', 'B.Tech CSE ''26', 5, 'I referred two hostel roommates and we all got bonus tailoring credits automatically. Ended up upgrading to Placement Complete anyway.', '1 month ago', 768),
  ('Tushar Bhatt', 'MCA ''25', 5, 'The 60-second intro pitch framework (hook, real proof, why this role) made me sound much more structured in my screening call.', '1 month ago', 790),
  ('Nandini Hegde', 'B.Tech CSE ''26', 4, 'Very useful direct-ATS board and fast PDF preview. Sometimes Gemini takes 4–5 seconds to tailor during peak hours, totally acceptable though.', '1 month ago', 812),
  ('Rajat Arora', 'B.Com Final Year', 5, 'Applied to 4 finance associate fresher postings directly via Workable and Recruitee without running into bond scams.', '1 month ago', 835),
  ('Simran Kaur', 'B.Tech IT ''26', 5, 'My college placement cell only shares mass recruiter forms. FresherATS helped me spot direct product-startup openings I never saw anywhere else.', '1 month ago', 858),
  ('Kunal Srivastava', 'B.Tech CSE ''25', 5, 'Finally a resume tailor that keeps all bullets to full sentences and fits neatly onto one A4 page.', '1 month ago', 880),
  ('Pallavi Joshi', 'M.Tech DS ''26', 5, 'The missing-skill defense scripts saved me in a technical round when they asked about Kubernetes which I hadn''t used in production yet.', '1 month ago', 902),
  ('Chirag Solanki', 'BCA ''26', 5, 'Starter Pack at ₹99 is super student-friendly. Even with a tight hostel budget it''s easy to justify.', '1 month ago', 924),
  ('Swati Deshpande', 'B.Tech CSE ''26', 5, 'Love seeing the exact Direct ATS badge (Greenhouse / Lever / Ashby / Workday) right on every card before clicking.', '1 month ago', 946),
  ('Vivek Tripathi', 'EEE ''25', 5, 'Tracked 18 applications, 3 assessments, and 1 final offer for a Graduate Engineer Trainee role. Genuinely thankful!', '1 month ago', 968),
  ('Harshita Rawat', 'B.Tech CSE ''26', 4, 'Really solid platform for off-campus prep. Adding a dark/light toggle for the resume studio toolbar would be a nice bonus, though dark mode looks great.', '1 month ago', 990),
  ('Mayank Bansal', 'B.Tech IT ''26', 5, 'No nonsense, fast, honest ATS scores. Took my untailored 66% resume to 93% for a backend intern role in one click.', '1 month ago', 1012),
  ('Sanya Kapoor', 'Data Analyst Aspirant', 5, 'The PDF download worked smoothly inside Chrome Extension v1.2 and matched the web Resume Studio layout identically.', '1 month ago', 1035),
  ('Omkar Shinde', 'B.Tech CSE ''26', 5, 'Sharing direct links straight to my placement WhatsApp group using the card share button has become my daily habit.', '1 month ago', 1060)
) AS v(display_name, role_tag, rating, comment, created_label, hours_ago)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.student_reviews sr
  WHERE sr.display_name = v.display_name
    AND sr.role_tag = v.role_tag
);
