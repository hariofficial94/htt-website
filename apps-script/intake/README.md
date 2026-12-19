# HTT Website Intake (Apps Script)

Receives the website's enquiry form and adds it to the HTT Enquiry CRM:
a lead (IDs `W0001`…, Source "Website"), an open "Call" follow-up due now,
and an email to every CRM user who gets the digest.

It is a **separate** Apps Script project. The CRM's own code, deployment and
triggers are not changed.

## One-time setup (Mac, signed in to clasp as hariofficial94@gmail.com)

1. **Copy the CRM sheet ID.** Open the CRM's Apps Script project, go to
   **Project Settings → Script properties**, and copy the value of
   `CRM_SPREADSHEET_ID`.
2. **Create the project from Terminal:**
   ```bash
   cd ~/Code
   git clone https://github.com/hariofficial94/htt-website.git   # skip if already cloned
   cd htt-website && git pull
   cd apps-script/intake
   clasp create --type standalone --title "HTT Website Intake"
   git checkout appsscript.json     # keep our settings if clasp replaced the file
   clasp push -f
   clasp open
   ```
3. **Add the sheet ID.** In the editor that opens: **Project Settings → Script properties →
   Add script property**. Name `CRM_SPREADSHEET_ID`, value = the ID from step 1. Save.
4. **Test it.** Back in the **Editor**, choose `testIntake` in the function menu and click **Run**.
   Allow the permissions it asks for (Sheets and sending email). Then check:
   - the CRM shows a lead "TEST Website Child" with a call follow-up due now
   - you and Kavya got a "New website enquiry" email

   Then remove the test lead: in the **CRM** project, run `clearTestData`.
5. **Deploy.** **Deploy → New deployment → Select type: Web app**.
   Execute as: **Me**. Who has access: **Anyone**. Click **Deploy** and copy the **Web app URL**.
6. **Commit `.clasp.json`** (it only holds the script ID) and send Claude the Web app URL.
   It goes into `src/data/site.ts` as `intakeUrl`. Until then, the form keeps using WhatsApp.

## Updating later

Edit `Code.js`, then `clasp push`, and in the editor **Deploy → Manage deployments →
Edit (pencil) → Version: New version → Deploy**. The URL stays the same.

## If the CRM's columns change

This script writes by column name, so new CRM columns are safe. If a column it uses is
renamed (Lead_ID, Student_Name, Parent_Name, Phone, Grade, Board, Country, Source, Interest,
Parent_Concern, Stage, or the Activities columns), update `saveEnquiry_` here too.
