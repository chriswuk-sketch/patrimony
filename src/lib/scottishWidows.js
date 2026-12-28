// Yahoo Finance doesn't cover Scottish Widows pension funds. This is the service behind
// the provider's own price page, https://www.scottishwidows.co.uk/funds.html, which is
// updated each working day. It is not a documented API, so it can change without notice.
const SEARCH_URL = 'https://digitalfundservice.feprecisionplus.com/FundDataService.svc/GetRowIdList'

export function fundSearchUrl(isin) {
  // The service answers 400 if any of the fields is missing
  const query = {
    FilteringOptions: { SearchText: isin },
    ProjectName: 'scottishwidows',
    GrsProjectId: '5000042',
    LanguageId: '1',
    ToolId: '1',
    PageSize: 25,
    PrefetchPageStart: 1,
    UseCombinedOngoingChargeTER: false,
  }
  return `${SEARCH_URL}?jsonString=${encodeURIComponent(JSON.stringify(query))}`
}

// Returns null unless exactly one fund matched: the CS7, CS8, CS9 and "ex UK" versions
// have near-identical names but different prices, so a guess could go unnoticed.
export function parseFundSearch(response) {
  if (!response?.Units) return null
  const funds = JSON.parse(response.Units).DataList ?? []
  if (funds.length !== 1) return null

  const [{ Common: common, Price: details }] = funds
  const { Amount: price, Currency: currency } = details?.Price ?? {}
  if (!(price > 0) || !details.PriceDate) return null
  return {
    name: common.Name,
    price,
    currency, // GBX, so in pence
    timestamp: new Date(`${details.PriceDate}Z`).toISOString(),
  }
}
