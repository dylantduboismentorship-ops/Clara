# Clara backend: setup steps

The code is done. These are the steps only you can do (accounts, keys, billing).
Until they're done, the live site works exactly as before: setup is saved on the visitor's device and "Log in" says accounts open soon.

---

## Part 1: Supabase (accounts + database), about 15 minutes

1. Go to **https://supabase.com/dashboard** and sign up (or sign in).
2. Click **New project** (green button). Name it `clara`, pick region **East US (North Virginia)**, and let it generate a database password. Save that password in your password manager. Click **Create new project** and wait about 2 minutes until the dashboard loads.
3. In the left sidebar click **SQL Editor**, then **New query** at the top.
4. Open `supabase/migrations/20261217000000_clara_init.sql` from the project, copy all of it, paste it into the query box and click **Run** (bottom right). You should see **"Success. No rows returned."**
   Then click **New query** again and do the same with `supabase/migrations/20261217010000_medications.sql` (this adds the saved medication list). Same success message.
   Then once more with `supabase/migrations/20261217020000_labs_visits.sql` (lab results, Visit Mode, and the private file storage they use). Same success message. To check it: left sidebar **Storage** should now show a bucket called `health-files` marked **Private**.
   Then `supabase/migrations/20261217030000_plans.sql` (plans: one free lab report and one free visit recap per person), and last `supabase/migrations/20261217040000_billing.sql` (Stripe billing). Same success message each time.
5. Left sidebar: **Authentication** > **Emails** (under Configuration). Open the **Magic Link** template and replace the message body with:
   ```html
   <h2>Your Clara sign-in code</h2>
   <p>Enter this code on the site to sign in:</p>
   <p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
   <p>It expires in 1 hour. If you didn't ask for it, you can ignore this email.</p>
   ```
   Click **Save**. Do the same for the **Confirm signup** template (new people get that one).
   Set the subject on both to `Your Clara sign-in code`.
6. Still in Authentication, click **URL Configuration** and set **Site URL** to your Netlify address (for example `https://your-site.netlify.app`). Click **Save**.
7. Left sidebar: **Project Settings** (gear icon) > **API Keys**. Keep this tab open. You need three values:
   - **Project URL** (also under Project Settings > Data API)
   - the **Publishable key** (starts with `sb_publishable_`)
   - the **Secret key** (starts with `sb_secret_`; click the eye icon to reveal it). Never paste the secret key anywhere except Netlify.

## Part 2: Netlify keys, about 5 minutes

1. Go to **https://app.netlify.com**, open the site, then **Site configuration** (left sidebar) > **Environment variables**.
2. Click **Add a variable** > **Add a single variable** for each of these:

   | Key | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | Project URL |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable key |
   | `SUPABASE_URL` | Project URL (again) |
   | `SUPABASE_SECRET_KEY` | Secret key (mark it **Contains secret values**) |
   | `REMINDERS_DRY_RUN` | `1` |

3. Deploy the new code (upload to GitHub as usual). Netlify rebuilds automatically.
4. **Check that it worked:** open the site, click **Log in**, enter your email. You should get an email with a 6-digit code within a minute, and after entering it the button in the top right says **Sign out**.
5. Go through **Get started**, add an appointment 2+ days out with "Text message" on and your mobile number entered. In Supabase **Table Editor** > `reminders`, you should see rows with `status = pending`. With dry run on, they get marked `sent` at the right time and the text shows up in Netlify > **Logs** > **Functions** > `send-reminders` instead of going to your phone.

**Note:** Supabase's built-in email sender only allows a few emails an hour. That's fine for testing. Before launch, connect a real sender (Resend is easiest) under Authentication > Emails > **SMTP Settings**.

## Part 2b: Lab results and Visit Mode keys, about 10 minutes

Lab results need a Claude key. Visit Mode needs a Claude key and an AssemblyAI key (AssemblyAI turns the recording into text).

**Claude (Anthropic)**
1. Go to **https://platform.claude.com** and sign up or sign in. This is the developer console, separate from a regular Claude chat account.
2. Left sidebar: **Billing**. Add a card and buy a small amount of credit to start ($20 covers hundreds of lab reports and visits).
3. Left sidebar: **API keys** > **Create key**. Name it `clara-netlify`. Copy the key (starts with `sk-ant-`). It's shown only once.

**AssemblyAI**
4. Go to **https://www.assemblyai.com/dashboard/signup** and create an account.
5. On the dashboard, click **Billing** and add a card. Without a card the account is capped at a few free hours.
6. Click **API Keys** in the left sidebar and copy the key.

**Netlify**
7. Back in Netlify > **Site configuration** > **Environment variables**, add these two (mark both **Contains secret values**):

   | Key | Value |
   |---|---|
   | `ANTHROPIC_API_KEY` | the Claude key from step 3 |
   | `ASSEMBLYAI_API_KEY` | the AssemblyAI key from step 6 |

8. Deploy (upload to GitHub as usual).
9. **Check that it worked:**
   - Sign in, open **Lab results**, upload any lab PDF from your patient portal. Within about a minute you should see "Here's what your results say."
   - Open **Visit Mode**, tick the consent box, tap **Start listening**, talk for 30 seconds as if you were a doctor giving instructions, then tap **End visit**. In a minute or two you should see a recap and a message from Clara.
   - In Supabase > **Storage** > `health-files`, the recording should already be gone (it's deleted as soon as the text is ready). The lab files stay until the person deletes the report.
   - If something fails: Netlify > **Logs** > **Functions** > `process-lab` or `process-visit` shows the error.

**What it costs:** about 13¢ of AssemblyAI per 20-minute visit, plus a few cents of Claude per visit or lab report. Each chat answer in the debrief is a fraction of a cent.

**Free tries and paid plans:** everyone gets one free lab report and one free visit recap. A report or recording Clara can't read doesn't count. After that, the page shows "See plans." Paid plans switch on automatically through Stripe (Part 2c). To give someone a free paid plan (a tester, a friend, a partner) without Stripe:
1. Supabase > **Table Editor** > `profiles`.
2. Find the person's row (the `id` matches their user in **Authentication** > **Users**).
3. Double-click the `plan` cell, change `free` to `individual` or `family`, and press Enter.
4. Refresh Lab results or Visit Mode on the site. The "Your first ... is free" line is gone, and there's no limit.
   (Only do this for people who aren't paying through Stripe. For a paying customer, Stripe's next update overwrites the change.)

**Safety fallback is on:** if Claude's newest model declines a request, the request automatically retries on another Claude model, so the person still gets an answer. No setup needed.

## Part 2c: Stripe (paid plans), about 20 minutes

Set it up in **test mode** first, so you can run a fake payment end to end. Going live is the last section.

**In Stripe**
1. Go to **https://dashboard.stripe.com/register** and create an account (or sign in). Check the top of the dashboard says you're in a **sandbox** / **test mode**. If not, use the account menu (top left) to switch to a sandbox.
2. Left sidebar: **Product catalog** > **+ Create product**. Name: `Clara Individual`. Pricing: **Recurring**, **$14.99**, **Monthly**. Click **Add product**.
3. Open the product you just made. In the **Pricing** section, click the price and copy its **Price ID** (starts with `price_`). Save it somewhere for step 9.
4. Repeat steps 2–3 for `Clara Family` at **$29.99** monthly.
5. Top right search bar: type **API keys** and open it. Copy the **Secret key** (starts with `sk_test_`; click **Reveal**).
6. Search **Webhooks** and open it. Click **+ Add destination** (or **Add endpoint**).
   - Events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`
   - Destination type: **Webhook endpoint**
   - Endpoint URL: `https://YOUR-SITE.netlify.app/api/billing/webhook` (your real Netlify address)
   - Click **Create destination**.
7. On the new webhook's page, copy the **Signing secret** (starts with `whsec_`; click **Reveal**).
8. Search **Customer portal** (under Settings > Billing) and click **Activate**. Turn on:
   - **Customers can update payment methods**
   - **Customers can cancel subscriptions** (choose "At end of billing period")
   - **Customers can switch plans**, then add both products (Clara Individual and Clara Family)
   Click **Save**.

**In Netlify**
9. **Site configuration** > **Environment variables**, add these four (mark all **Contains secret values**):

   | Key | Value |
   |---|---|
   | `STRIPE_SECRET_KEY` | the secret key from step 5 |
   | `STRIPE_WEBHOOK_SECRET` | the signing secret from step 7 |
   | `STRIPE_PRICE_INDIVIDUAL` | Individual's price ID from step 3 |
   | `STRIPE_PRICE_FAMILY` | Family's price ID from step 4 |

10. Deploy (upload to GitHub as usual).

**Check that it worked (test mode, no real money)**
11. On the site, sign in, scroll to **Pricing** and click **Get started** under Individual. You should land on a Stripe checkout page for $14.99/month.
12. Pay with Stripe's test card: `4242 4242 4242 4242`, any future expiry date, any 3-digit CVC, any ZIP.
13. You come back to **Your plan**. Within a few seconds it should say **Payment confirmed** and **Individual**. Lab results and Visit Mode now have no limit.
14. Click **Manage plan and billing**. Stripe's portal opens. Click **Cancel subscription** and confirm, then **Return** to the site. **Your plan** should say "Cancelled. You keep everything until (date)."
15. If step 13 never confirms: Stripe > **Webhooks** > your webhook shows each delivery and any error, and Netlify > **Logs** > **Functions** > `stripe-webhook` shows what the site did with it.

**Going live (when you're ready to take real payments)**
16. In Stripe, finish **Activate payments** (business details and bank account), then switch out of the sandbox to your live account.
17. Live mode has its own products, keys, webhook and portal settings. Repeat steps 2–8 there.
18. In Netlify, replace all four `STRIPE_` values with the live ones and deploy. Your test subscriptions stay in the sandbox and don't carry over.

---

## Part 2d: Clara's voice and live face, about 20 minutes (plus ~4 hours of waiting)

Until this is done, "Read it to me" uses the phone's built-in voice and Visit Mode shows Clara's photo. Do the face first, because Simli takes about 4 hours to build her.

**Her face (Simli)**
1. Go to **https://app.simli.com** and sign up. Add a payment method when it asks (live video is billed by the minute).
2. Go to **https://app.simli.com/create/select** and choose to make an avatar from a photo.
3. Upload Clara's picture: in the `clara-site` folder you unzipped, it's `public/clara.jpg`. Name it `Clara` and start it. Simli says it takes about 4 hours.
4. When it's ready, open **Your Avatars** on **https://app.simli.com**, click Clara and copy her **Face ID** (a long code with dashes).
5. In the Simli dashboard, find **API Key** (in your account/settings menu) and copy it.

**Her voice (ElevenLabs)**
6. Go to **https://elevenlabs.io** and sign up. Pick a **paid plan** (Starter or Creator). The free plan doesn't allow business use.
7. Left sidebar: **Voices** > **Create a voice** > **Voice Design**. Paste this description:
   > A warm, calm American woman in her early forties, like a kind nurse who has known you for years. Clear, unhurried and reassuring, gently upbeat. Natural and conversational, never robotic or salesy.
   Click **Generate**, play the previews, pick your favorite (you can tweak the description and generate again), name it `Clara` and click **Save**.
8. In **Voices** > **My Voices**, open Clara's **⋯** menu and click **Copy voice ID**.
9. Bottom left: **Developers** > **API keys** > **Create API key**. Name it `Clara website`, give it **Text to Speech** access, create it and copy the key.

**In Netlify**
10. **Site configuration** > **Environment variables**, add these four (mark them **Contains secret values**):

    | Key | Value |
    |---|---|
    | `ELEVENLABS_API_KEY` | the key from step 9 |
    | `ELEVENLABS_VOICE_ID` | the voice ID from step 8 |
    | `SIMLI_API_KEY` | the key from step 5 |
    | `SIMLI_FACE_ID` | the Face ID from step 4 |

11. Redeploy: **Deploys** > **Trigger deploy** > **Deploy site**.

**Check that it worked**
12. Open **Visit Mode** on the site, click **See an example recap**, then **Read my recap to me**. You should hear Clara's new voice, not the robot voice. This part works even before sign-in is set up.
13. Once sign-in works (Part 1), sign in and start a visit. Clara's picture shows **Joining…**, then **Live**, and she moves. End the visit, wait for the recap, and tap **Read my recap to me**: her lips move with her words. If you scroll down while she's talking, she follows you in a small circle in the bottom-left corner.

**What it costs:** ElevenLabs charges by the characters read aloud, and Simli by the minutes Clara is live on screen. Check both pricing pages for current rates. To keep Simli minutes down, her live video only runs inside Visit Mode. It stays on for the whole recording, ends after 5 quiet minutes on the recap, and ends as soon as the person leaves Visit Mode. If either service is down or not set up, the site quietly falls back to her photo and the built-in voice.

---

## Part 3: Twilio (real texts), start now because approval takes 1-3 weeks

1. Sign up at **https://www.twilio.com/try-twilio** and upgrade the account (add billing).
2. Console > **Phone Numbers** > **Buy a number**: a local 813 number with SMS.
3. Console > **Messaging** > **Regulatory compliance** > **A2P 10DLC**: register your **Brand** (needs the business's legal name and EIN), then a **Campaign**:
   - Use case: **Account Notification**
   - Sample message: `Hi Pat, it's Clara from In Your Corner. Reminder: you have an appointment tomorrow at 10:00 AM. Open Clara for the details. Reply STOP to stop texts.`
   - Opt-in description: "Users enter their mobile number and tick an unchecked consent box during account setup on our website", plus the consent wording from the site (in `src/lib/auth.ts`, `SMS_CONSENT`).
4. Console > **Messaging** > **Services** > **Create Messaging Service**, add your number to it, and attach the approved campaign.
5. In Netlify environment variables, add `TWILIO_ACCOUNT_SID` (starts `AC`), `TWILIO_AUTH_TOKEN` (secret) and `TWILIO_MESSAGING_SERVICE_SID` (starts `MG`), then **delete** `REMINDERS_DRY_RUN` and redeploy.

---

## Before real patients use it

- **Health privacy (correction to an earlier note):** HIPAA generally does not apply to a consumer app that people sign up for and use for themselves, because you are not a doctor, hospital, insurer or their contractor. So the Supabase HIPAA add-on and BAAs are **not legally required** for this model. Other rules still apply: the FTC Health Breach Notification Rule (you must notify people if their health data leaks) and state health-data laws such as Washington's My Health My Data Act. Before launch, have a health-privacy attorney review the privacy policy, the sign-up consent and the medication page disclaimer. If you ever sign a contract with a clinic or health plan to serve their patients, HIPAA would apply to that work.
- **Lab results and Visit Mode (also for the attorney):**
  - The privacy policy must say that uploaded lab reports go to Anthropic (Claude) and recordings go to AssemblyAI to be processed. Neither is a medical provider. Anthropic doesn't train on API data by default. Check AssemblyAI's current data terms and turn off any "use my data to improve models" option in its dashboard.
  - **Recording consent:** Florida and about a dozen other states require everyone's consent to record a conversation. The app makes the person tick "Everyone in the room said it's okay to record" before it starts, and saves when they did. Ask the attorney whether that wording is enough.
  - Both features explain and never diagnose. Clara only repeats the lab's own flags and ranges, and only what the clinician actually said in the room. Have the attorney read the disclaimers at the bottom of both pages.
- **Payments:** the privacy policy and terms should name Stripe as the payment processor, and the terms need a refund and cancellation policy. Card details go straight to Stripe and never touch this site or Supabase.
- **Phone confirmation:** add a "Reply YES to confirm" first text so nobody can sign up someone else's number. This is the next piece to build.
