# Spell & Play

Spell & Play helps parents and educators turn spelling lists into paper activities for home and the classroom. Design every game so children can play it on the printed pages. The worksheet builder updates the preview as you type and can print or download US Letter PDFs with optional answer keys.

## Run the builder

```sh
npm --prefix client ci
npm run client
```

Open the local URL printed by Vite. For a production build, run `npm --prefix client run build`. The build output goes to `client/dist`.

## Make a worksheet

Enter up to 40 words and choose an activity. The example list is available in the builder. Word searches, scrambles, and missing-letter worksheets can be shuffled. Select **Fill in the blank** to draft missing sentence clues. The builder requests clues once per word list, and list changes allow a new request for any missing clues. Open **Edit sentence clues** to revise them or write your own. The example list comes with ready-made clues. A spelling test can play words using the browser’s speech service when available.

The printable games are Spelling Bingo, Roll & Spell, Secret Message, and Crossword. Bingo makes four player cards and a caller sheet per set. Roll & Spell uses a regular six-sided die. Secret Message and Crossword can include answer pages. Each Crossword page includes a word bank for that grid. Crossword shares the editable sentence clues with Fill in the blank.

Worksheet generation runs in the browser. The current draft is kept in session storage, and the Print option uses the browser’s print layout. The Download PDF option produces an image-based PDF. Use the Print option to save a PDF with selectable text in a supported browser.

## Enable sentence generation

Set `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_WORKERS_AI_TOKEN` in the Spell & Play Vercel project’s server environment. Use the Workers AI token template in the Cloudflare dashboard and set the token as Sensitive in Vercel. Redeploy after saving the variables. The `/api/sentence-clues` function sends the spelling words that need clues to Cloudflare Workers AI. The editable clue fields are available when automatic generation is unavailable.

## Project layout

- `client/index.html` and `client/src/studio/` provide the worksheet builder.
- `client/api/sentence-clues.js` is the Vercel Function for automatic sentence clues.
- `client/public/` contains the favicon, share image, and other static assets.
- `server/` contains the existing Express worksheet API. Its existing deployment and environment variables are independent of the builder. To run it locally for API work, install its dependencies, set `OPENAI_API_KEY` and `PORT=8080` in `server/.env`, and run `npm run server`.

The client retains the Vercel route rewrites for `/activities`, `/preview`, `/help`, and `/privacy`.
