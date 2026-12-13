/**
 * Brands and government services that Indian scams most often impersonate,
 * with their official domains. Used by check_domain to spot look-alikes such as
 * "sbi-kyc-update.top" or "indiapost-redelivery.com".
 *
 * Note: under RBI's 2025 direction, Indian banks are moving to the exclusive
 * ".bank.in" domain, so both old and new bank domains are listed.
 */
export interface Brand {
  name: string;
  keywords: string[];
  official: string[];
}

export const BRANDS: Brand[] = [
  { name: 'State Bank of India', keywords: ['sbi', 'onlinesbi', 'yono'], official: ['sbi.co.in', 'onlinesbi.sbi', 'sbi.bank.in', 'onlinesbi.sbi.bank.in', 'sbicard.com', 'sbilife.co.in', 'sbimf.com', 'sbigeneral.in', 'sbisecurities.in'] },
  { name: 'HDFC Bank', keywords: ['hdfc', 'hdfcbank'], official: ['hdfcbank.com', 'hdfc.bank.in', 'hdfcbank.bank.in', 'hdfclife.com', 'hdfcergo.com', 'hdfcsec.com', 'hdfcfund.com', 'hdfc.com'] },
  { name: 'ICICI Bank', keywords: ['icici', 'icicibank'], official: ['icicibank.com', 'icici.bank.in', 'icicibank.bank.in', 'icicidirect.com', 'iciciprulife.com', 'icicilombard.com'] },
  { name: 'Axis Bank', keywords: ['axisbank', 'axis-bank'], official: ['axisbank.com', 'axis.bank.in', 'axisbank.bank.in'] },
  { name: 'Kotak Mahindra Bank', keywords: ['kotak'], official: ['kotak.com', 'kotak.bank.in', 'kotakbank.bank.in', 'kotaksecurities.com', 'kotaklife.com'] },
  { name: 'Punjab National Bank', keywords: ['pnb', 'pnbindia'], official: ['pnbindia.in', 'pnb.bank.in', 'pnbhousing.com'] },
  { name: 'Bank of Baroda', keywords: ['bankofbaroda', 'barodabank'], official: ['bankofbaroda.in', 'bankofbaroda.bank.in'] },
  { name: 'Paytm', keywords: ['paytm'], official: ['paytm.com', 'paytm.in', 'paytmbank.com', 'paytmmoney.com', 'paytmmall.com'] },
  { name: 'PhonePe', keywords: ['phonepe'], official: ['phonepe.com'] },
  { name: 'Google Pay', keywords: ['gpay', 'googlepay'], official: ['google.com', 'pay.google.com'] },
  { name: 'NPCI / UPI', keywords: ['npci', 'bhim', 'upi'], official: ['npci.org.in', 'bhimupi.org.in'] },
  { name: 'Reserve Bank of India', keywords: ['rbi'], official: ['rbi.org.in'] },
  { name: 'Amazon', keywords: ['amazon', 'amzn'], official: ['amazon.in', 'amazon.com', 'amzn.to', 'amzn.in', 'amazonaws.com', 'amazonpay.in', 'media-amazon.com', 'amazon.co.uk'] },
  { name: 'Flipkart', keywords: ['flipkart', 'fkrt'], official: ['flipkart.com', 'fkrt.it', 'dl.flipkart.com'] },
  { name: 'Myntra', keywords: ['myntra'], official: ['myntra.com'] },
  { name: 'Meesho', keywords: ['meesho'], official: ['meesho.com'] },
  { name: 'India Post', keywords: ['indiapost', 'india-post', 'speedpost'], official: ['indiapost.gov.in'] },
  { name: 'FedEx', keywords: ['fedex'], official: ['fedex.com'] },
  { name: 'DHL', keywords: ['dhl'], official: ['dhl.com', 'dhl.co.in'] },
  { name: 'Blue Dart', keywords: ['bluedart'], official: ['bluedart.com'] },
  { name: 'Delhivery', keywords: ['delhivery'], official: ['delhivery.com'] },
  { name: 'IRCTC', keywords: ['irctc'], official: ['irctc.co.in', 'irctctourism.com'] },
  { name: 'Income Tax Department', keywords: ['incometax', 'income-tax', 'itrefund', 'efiling'], official: ['incometax.gov.in', 'incometaxindia.gov.in'] },
  { name: 'EPFO', keywords: ['epfo', 'epfindia'], official: ['epfindia.gov.in', 'epfo.gov.in'] },
  { name: 'UIDAI / Aadhaar', keywords: ['uidai', 'aadhaar', 'aadhar'], official: ['uidai.gov.in', 'myaadhaar.uidai.gov.in'] },
  { name: 'Parivahan (e-Challan)', keywords: ['parivahan', 'echallan', 'e-challan', 'challan'], official: ['parivahan.gov.in', 'echallan.parivahan.gov.in'] },
  { name: 'DigiLocker', keywords: ['digilocker'], official: ['digilocker.gov.in'] },
  { name: 'LIC', keywords: ['licindia'], official: ['licindia.in'] },
  { name: 'Airtel', keywords: ['airtel'], official: ['airtel.in', 'airtel.com', 'airtelxstream.in', 'airtelbank.com'] },
  { name: 'Jio', keywords: ['jio'], official: ['jio.com', 'jiomart.com', 'jiocinema.com', 'jiosaavn.com', 'jiohotstar.com', 'jiofinance.com'] },
  { name: 'Vi (Vodafone Idea)', keywords: ['myvi', 'vodafone', 'vodafoneidea'], official: ['myvi.in'] },
  { name: 'BSES / Electricity', keywords: ['bses', 'electricity-bill', 'bijli', 'tatapower'], official: ['bsesdelhi.com', 'tatapower-ddl.com', 'tatapower.com'] },
  { name: 'WhatsApp', keywords: ['whatsapp'], official: ['whatsapp.com', 'wa.me', 'whatsapp.net'] },
  { name: 'Netflix', keywords: ['netflix'], official: ['netflix.com'] },
  { name: 'National Cyber Crime Portal', keywords: ['cybercrime'], official: ['cybercrime.gov.in'] },
];

/** Cheap TLDs that are heavily abused for throwaway phishing domains. */
export const SUSPICIOUS_TLDS = new Set([
  'top', 'xyz', 'icu', 'buzz', 'click', 'live', 'shop', 'online', 'site', 'cfd', 'sbs', 'rest', 'lol', 'cyou', 'vip', 'win', 'loan', 'work', 'tk', 'ml', 'ga', 'cf', 'gq', 'cc', 'support', 'help', 'link', 'club', 'monster', 'quest', 'bond',
]);

export const URL_SHORTENERS = new Set([
  'bit.ly', 'tinyurl.com', 't.ly', 'cutt.ly', 'is.gd', 'rb.gy', 'shorturl.at', 'goo.gl', 'ow.ly', 't.co', 'rebrand.ly', 's.id', 'tiny.cc', 'v.gd', 'shorturl.gg', 'surl.li', 'u.to',
]);
