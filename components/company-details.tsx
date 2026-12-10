import { COMPANIES_HOUSE_URL, COMPANY_INCORPORATED, COMPANY_NUMBER, COMPANY_SIC, COMPANY_SITE, COMPANY_STATEMENT, COMPANY_TYPE, COMPANY_TRADING_NAME, REGISTERED_OFFICE_NOTE } from "@/lib/company";

export function CompanyDetails() {
  return (
    <>
      <p>{COMPANY_STATEMENT}</p>
      <p>{REGISTERED_OFFICE_NOTE}</p>
      <p>Trading name: {COMPANY_TRADING_NAME}. Company type: {COMPANY_TYPE}. Incorporated on {COMPANY_INCORPORATED}. Registered in England and Wales. Nature of business: {COMPANY_SIC.join(" and ")}. Website: <a href={COMPANY_SITE}>{COMPANY_SITE}</a>.</p>
      <p><a href={COMPANIES_HOUSE_URL}>Companies House record for company {COMPANY_NUMBER}</a>. No VAT number, ICO registration number, telephone number, or returns address is published here.</p>
    </>
  );
}
