// TENANCY — the same levels as the API's api/tenancy.js (company).
// Keep the two in step.
export const tenancy = {
  "levels": [
    {
      "key": "l1",
      "label": "Company",
      "name": "companyId",
      "header": "x-company-id",
      "table": "companies"
    }
  ],
  "slots": {
    "l1": {
      "name": "companyId",
      "header": "x-company-id"
    }
  }
}
