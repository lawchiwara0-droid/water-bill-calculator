# ZINWA Water Bill Assistant

An independent water bill estimator for Zimbabwe. It is **not** an official ZINWA application and does not show account balances or confirm payments.

Default tariffs are the published 1 June 2023 ZINWA reference schedule. They are **not confirmed as current**. Fixed charges, minimum charges and levies are off until verified against real bills.

## Run

```
npm install
npm run dev      # http://localhost:3000
npm test         # calculation tests
npm run build
```

## Validating against real bills

1. Redact names, account numbers and addresses.
2. Enter the readings, then the actual total in the Test Log.
3. If the estimate differs, check in this order: readings and consumption, bands and rates, fixed and minimum charges, levies and their base, arrears and other items, billing period, exchange rate.
4. Do not change the tariff to force one bill to match. Compare several bills first.

## Notes

- Calculations live in `src/lib/calculator.ts` and have no UI dependencies.
- Each charge is rounded to cents before adding, so displayed lines always sum to the total.
- Data is stored in the browser (localStorage) only. Export the test log CSV regularly.
