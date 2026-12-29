This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Mess payment setup

Use a separate MongoDB database for each mess. The app reads one business profile per database. Set `MONGODB_URI` and `JWT_SECRET` in the server environment of each deployment. Keep credentials out of Git and browser code.

In **Owner → Business Settings**, enter the contact phone, select **Use contact number for UPI payments** if appropriate, and enter the UPI ID. Upload the QR and save. A linked phone updates with the contact number. When changing recipients, also replace the QR and UPI ID. Check the recipient in a UPI app before sharing the page.

### Optional Cloudinary storage

By default the app saves QR images and logos in MongoDB. To use [Cloudinary uploads](https://cloudinary.com/documentation/node_image_and_video_upload), set these three server-only variables in the environment running Next.js and restart or redeploy.

- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_API_KEY`
- `CLOUDINARY_API_SECRET`

Check **Media configuration** in Business Settings to see which storage provider is active. Select the image again and save to move an existing image to Cloudinary. Each file may be up to 2 MB. Standard Cloudinary image URLs are public to anyone with the link. Replacing or removing an image updates the database reference and leaves previous assets in the Cloudinary account. The app still needs MongoDB to load the correct settings.

### Copy payment details to a hosted database

To copy an existing profile's payment fields and contact number, use Node 22.12+ with the local database in `.env.development.local` and the hosted database in `.env.local`. Both databases must already contain exactly one matching mess profile. The script copies the stored image or URL directly and leaves unrelated fields alone. Preview the changes before applying them.

```sh
node src/scripts/sync-mess-payment.mjs "Exact mess name"
node src/scripts/sync-mess-payment.mjs "Exact mess name" --apply
```

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
