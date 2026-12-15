export const COMPANY_LEGAL_NAME = "GRANDMASTERTCG LTD";
export const COMPANY_TRADING_NAME = "GrandmasterTCG";
export const COMPANY_NUMBER = "17621175";
export const COMPANY_TYPE = "Private limited company";
export const COMPANY_INCORPORATED = "6 December 2026";
export const COMPANY_SIC = ["47910", "63120"] as const;
export const COMPANY_SITE = "https://grandmastertcg.co.uk";
export const COMPANIES_HOUSE_URL = "https://find-and-update.company-information.service.gov.uk/company/17621175";

export const COMPANY_STATEMENT = "GrandmasterTCG is operated by GRANDMASTERTCG LTD, a company registered in England and Wales under company number 17621175. Registered office: 66 Paul Street, London, England, EC2A 4NA, United Kingdom.";

export const REGISTERED_OFFICE_NOTE = "The registered office is the company's official address. It is not a shop, and it is not a returns address.";

export function companyEmailFooter() {
  return `${COMPANY_STATEMENT}\n${REGISTERED_OFFICE_NOTE}\nQuestions: support@grandmastertcg.co.uk`;
}
