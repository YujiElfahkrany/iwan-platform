// Which currency each country uses (ISO 3166 country code → ISO 4217 code),
// so a price can be shown in the visitor's own money. Countries that share a
// currency (the euro, the CFA francs, the East Caribbean dollar) are listed
// once per currency below.

const SHARED: Record<string, string> = {
  EUR: "AD AT AX BE BL CY DE EE ES FI FR GF GP GR HR IE IT LT LU LV MC ME MF MQ MT NL PM PT RE SI SK SM TF VA XK YT",
  XOF: "BF BJ CI GW ML NE SN TG",
  XAF: "CF CG CM GA GQ TD",
  XCD: "AG AI DM GD KN LC MS VC",
  USD: "AS BQ EC FM GU IO MH MP PR PW SV TC TL UM US VG VI",
  AUD: "AU CC CX HM KI NF NR TV",
  NZD: "CK NU NZ PN TK",
  XPF: "NC PF WF",
  DKK: "DK FO GL",
  NOK: "BV NO SJ",
  CHF: "CH LI",
  GBP: "GB GG IM JE",
  ANG: "CW SX",
  MAD: "EH MA",
  INR: "BT IN",
  ILS: "IL PS",
  ZAR: "LS NA ZA",
};

const SINGLE =
  "AE:AED AF:AFN AL:ALL AM:AMD AO:AOA AR:ARS AW:AWG AZ:AZN BA:BAM BB:BBD BD:BDT BG:BGN BH:BHD BI:BIF BM:BMD " +
  "BN:BND BO:BOB BR:BRL BS:BSD BW:BWP BY:BYN BZ:BZD CA:CAD CD:CDF CL:CLP CN:CNY CO:COP CR:CRC CU:CUP CV:CVE " +
  "CZ:CZK DJ:DJF DO:DOP DZ:DZD EG:EGP ER:ERN ET:ETB FJ:FJD FK:FKP GE:GEL GH:GHS GI:GIP GM:GMD GN:GNF GT:GTQ " +
  "GY:GYD HK:HKD HN:HNL HT:HTG HU:HUF ID:IDR IQ:IQD IR:IRR IS:ISK JM:JMD JO:JOD JP:JPY KE:KES KG:KGS KH:KHR " +
  "KM:KMF KP:KPW KR:KRW KW:KWD KY:KYD KZ:KZT LA:LAK LB:LBP LK:LKR LR:LRD LY:LYD MD:MDL MG:MGA MK:MKD MM:MMK " +
  "MN:MNT MO:MOP MR:MRU MU:MUR MV:MVR MW:MWK MX:MXN MY:MYR MZ:MZN NG:NGN NI:NIO NP:NPR OM:OMR PA:PAB PE:PEN " +
  "PG:PGK PH:PHP PK:PKR PL:PLN PY:PYG QA:QAR RO:RON RS:RSD RU:RUB RW:RWF SA:SAR SB:SBD SC:SCR SD:SDG SE:SEK " +
  "SG:SGD SH:SHP SL:SLE SO:SOS SR:SRD SS:SSP ST:STN SY:SYP SZ:SZL TH:THB TJ:TJS TM:TMT TN:TND TO:TOP TR:TRY " +
  "TT:TTD TW:TWD TZ:TZS UA:UAH UG:UGX UY:UYU UZ:UZS VE:VES VN:VND VU:VUV WS:WST YE:YER ZM:ZMW ZW:ZWL";

const COUNTRY_CURRENCY: Record<string, string> = Object.fromEntries([
  ...Object.entries(SHARED).flatMap(([currency, countries]) =>
    countries.split(" ").map((country) => [country, currency] as const)
  ),
  ...SINGLE.split(" ").map((pair) => pair.split(":") as [string, string]),
]);

/** The currency of a two-letter country code, or null for an unknown code. */
export function currencyForCountry(country: string | null | undefined): string | null {
  if (!country) return null;
  return COUNTRY_CURRENCY[country.toUpperCase()] ?? null;
}
