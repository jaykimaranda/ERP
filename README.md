# Small ERP

A small app for a business that buys and sells products.
Built with Next.js, React, TypeScript and shadcn/ui.

## Open it

1. In this folder, run `npm install` (first time only).
2. Run `npm run dev`.
3. Open http://localhost:3000 in your browser.

## Where things are

- `src/components/views`: one file per page
- `src/lib/erp.ts`: the rules, such as "shipping takes stock out and creates the invoice"
- `src/lib/sample-data.ts` and `sample-log.ts`: the made-up numbers and log. No database is connected yet.
- `src/app/globals.css`: colors

Changes you make in the app are kept until you refresh the page.
