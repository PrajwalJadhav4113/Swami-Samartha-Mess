# Swami Samartha Mess

One Next.js app serves the public rate list, owner tools and customer accounts. On a phone, use **More** for the settings and logout options. The owner can also open reports, payments, menu prices and holidays there.

[Preview the mobile home page and both dashboards with sample data](docs/mobile-preview.png)

## Run locally

Use Node.js 22.12 or newer on the 22.x line and install the locked dependencies with `npm ci`. Configure a development database and a separate session secret as described below. Run `npm run dev` and open [the home page](http://localhost:3000). For a production check, run `npm run build` followed by `npm start`.

## Download customer records

As the owner, go to **Customers → Download Excel** or **Settings → Backup → Download Excel**. Both include all customers even when you have filtered the list. For one customer, choose **Customers → Details → Download Excel**.

Choose **All months** or **One month**, then check **Include meals up to**. The end date is included. The default is today in India or the last day of a selected past month. **Daily meals** shows each day's lunch and dinner and a running count that resets each month. **Monthly totals** groups meals by customer and month. A full or half tiffin counts as one serving. Holidays and mess closures count as zero. Extra items and holidays have separate sheets.

Only customer names and mobile numbers appear as profile details. Keep the file private and download a fresh copy regularly while the database is available. Keep a separate database backup for restores.

Run the sample workbook checks with `node --experimental-strip-types --test tests/customer-workbook.test.mjs`.

## Mess payment setup

Use a separate MongoDB database for each mess. The app reads one business profile per database. Set `MONGODB_URI` and `JWT_SECRET` in the server environment of each deployment. Keep credentials out of Git and browser code.

In **Owner → Settings**, enter the contact phone, select **Use contact number for UPI payments** if appropriate, and enter the UPI ID. Upload the QR and save. A linked phone updates with the contact number. When changing recipients, also replace the QR and UPI ID. Check the recipient in a UPI app before sharing the page.

### Optional Cloudinary storage

By default the app saves QR images and logos in MongoDB. To use [Cloudinary uploads](https://cloudinary.com/documentation/node_image_and_video_upload), set these three server-only variables in the environment running Next.js and restart or redeploy.

- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_API_KEY`
- `CLOUDINARY_API_SECRET`

Check **Logo & Payment QR** in Settings to see which storage provider is active. Select the image again and save to move an existing image to Cloudinary. Each file may be up to 2 MB. Standard Cloudinary image URLs are public to anyone with the link. Replacing or removing an image updates the database reference and leaves previous assets in the Cloudinary account. The app still needs MongoDB to load the correct settings.

### Copy payment details to a hosted database

To copy an existing profile's payment fields and contact number, use Node 22.12+ with the local database in `.env.development.local` and the hosted database in `.env.local`. Both databases must already contain exactly one matching mess profile. The script copies the stored image or URL directly and leaves unrelated fields alone. Preview the changes before applying them.

```sh
node src/scripts/sync-mess-payment.mjs "Exact mess name"
node src/scripts/sync-mess-payment.mjs "Exact mess name" --apply
```

## Before a public launch

- Review [the login route](src/app/api/auth/login/route.ts). It creates a default owner with a fixed password if the database has no owner. Provision a private owner account, replace any default credentials and remove the public fallback before accepting logins.
- Verify calendar dates with an Indian time zone and entries on both ends of a month. The existing [customer calendar](src/app/customer/meals/page.tsx) converts local midnight to UTC when querying and matching dates. In Asia/Kolkata a 5 December UTC entry can appear under 6 December.
- Review [the login redirect](src/app/login/page.tsx) before launch and restrict it to internal destinations. The existing login handler uses its redirect query value directly.

## Vercel deployment

1. Import the repository root using [Vercel’s Next.js preset](https://vercel.com/docs/frameworks/full-stack/nextjs). Use `npm ci` and `npm run build`. Leave the output directory on the preset default. The app needs server routes for sessions, billing, and MongoDB.
2. Set [server environment variables](https://vercel.com/docs/environment-variables) in Vercel. Use separate databases and secrets for Preview and Production. Point `MONGODB_URI` at a database reachable by the server. Set a unique random `JWT_SECRET` in each environment. Keep all database, session and upload credentials server-only.
3. Start with a protected preview containing test data. Check the public prices, sign in with both roles, and verify an owner’s saved meal against the customer calendar. Check bill details, a PDF, and UPI recipient details without transferring money. Check logout and redirects for both roles.
4. Set a private random `CRON_SECRET` (at least 32 random alphanumeric characters) in Production before deploying. After resolving the launch issues, promote the verified version with production settings.

### Monthly bills

[Vercel Cron](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs) calls `GET /api/cron/monthly-billing` with the secret on days 28–31 at 17:00 UTC (10:30 PM India time, actual start can vary). Only the last Indian calendar day triggers billing. Finish meal and extra entries before then. Active customers with billable entries are processed using the existing rules, keeping earlier unpaid balances separate.

Check production logs after each run. A 401 means the secret is missing or incorrect. For failed or late entries, review existing bills and retry the affected month with an authenticated POST to the same route, for example `{"year":2026,"month":12}`. Use the header `Authorization: Bearer <CRON_SECRET>`. An empty POST processes the previous month. Review any split periods in Owner Billing.

Local development and Amplify need a separate scheduler. For Amplify, use a scheduled Lambda to send the authenticated GET at the same time. Configure only one scheduler.

For AWS hosting, follow [the Next.js guide for the new AWS Amplify](https://docs.aws.amazon.com/amplify/latest/userguide/ssr-amplify-support.html) to configure the Amplify adapter. Apply the same environment separation and checks.

## Visual assets

DM Sans and Fraunces are bundled locally with Fontsource. The default tiffin mark is in `src/app/icon.svg`. An uploaded logo takes precedence in the app.

The [thali](public/thali.webp) was generated with the built-in image tool and encoded as WebP with transparency.

<details>
<summary>Image prompt</summary>

Square cutout for a website. A single generous, authentic home-style Indian vegetarian thali on a round, polished stainless steel platter, photographed exactly overhead. Entire circular plate centered and almost filling the square with a small transparent margin all around. Five small shiny steel katoris arranged on the top and sides with golden tadka dal with a red chilli, vibrant paneer masala, green sabzi, spiced potatoes and white cucumber raita. Fluffy white basmati rice with coriander, two folded chapatis with toasted brown spots, a little pickle, pink onion slices and lime fill the rest. Rich, natural, appetising food photography in warm window light. Transparent background, no objects outside the plate, no text.

</details>
