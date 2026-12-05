# Spell & Play

Spell & Play turns a spelling list into printable activities for home and the classroom. The worksheet builder updates the preview as you type and can print or download US Letter PDFs with optional answer keys.

## Run the builder

```sh
npm --prefix client ci
npm run client
```

Open the local URL printed by Vite. For a production build, run `npm --prefix client run build`. The build output goes to `client/dist`.

## Make a worksheet

Enter up to 40 words and choose an activity. The example list is available in the builder. Word searches, scrambles, and missing-letter worksheets can be shuffled. For Fill in the blank, the example list comes with sentence clues. To use custom words, add sentences from **Edit sentence clues**. A spelling test can play words using the browser’s speech service when available.

Worksheet generation runs in the browser. The current draft is kept in session storage, and the Print option uses the browser’s print layout. The Download PDF option produces an image-based PDF. Use the Print option to save a PDF with selectable text in a supported browser.

## Project layout

- `client/index.html` and `client/src/studio/` provide the worksheet builder.
- `client/public/` contains the favicon, share image, and other static assets.
- `server/` contains the existing Express worksheet API. Its existing deployment and environment variables are independent of the builder. To run it locally for API work, install its dependencies, set `OPENAI_API_KEY` and `PORT=8080` in `server/.env`, and run `npm run server`.

The client retains the Vercel route rewrites for `/activities`, `/preview`, `/help`, and `/privacy`.
