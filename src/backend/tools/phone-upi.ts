import { parsePhoneNumberFromString } from 'libphonenumber-js/max';
import { getReportCount } from './community';

/**
 * check_phone and check_upi: offline analysis (no API needed) plus community
 * report counts. India-specific rules come from TRAI numbering guidelines.
 */

export interface PhoneReport {
  input: string;
  valid: boolean;
  e164: string | null;
  country: string | null;
  isIndian: boolean;
  lineType: string | null;
  notes: string[];
  communityReports: number;
}

// Country codes frequently seen in "digital arrest" / job-scam calls to India (I4C advisories).
const HIGH_RISK_CALLING_CODES = new Set(['92', '84', '855', '856', '62', '63', '234', '880', '95', '977']);

export async function checkPhone(raw: string): Promise<PhoneReport> {
  const cleaned = raw.replace(/[^\d+]/g, '');
  const digits = cleaned.replace(/\D/g, '');
  const notes: string[] = [];

  if (/^1600\d{6}$/.test(digits)) {
    notes.push('1600-series number: reserved by TRAI for service/transactional calls from banks and regulated financial entities.');
  }
  if (/^140\d{7}$/.test(digits)) {
    notes.push('140-series number: reserved for telemarketing/promotional calls.');
  }

  const parsed = parsePhoneNumberFromString(cleaned, 'IN');
  const isIndian = parsed?.country === 'IN';
  if (parsed && !isIndian) {
    notes.push(`International number from ${parsed.country ?? 'an unknown country'} (+${parsed.countryCallingCode}). Indian banks, police and government agencies do not call from foreign numbers.`);
    if (HIGH_RISK_CALLING_CODES.has(parsed.countryCallingCode)) {
      notes.push(`+${parsed.countryCallingCode} is a country code frequently reported in scam calls to India.`);
    }
  }
  if (isIndian && parsed?.getType() === 'MOBILE') {
    notes.push('A personal 10-digit Indian mobile number: normal for friends, family and small businesses. Banks and big companies send SMS from registered sender IDs (e.g. "AX-HDFCBK-S"), so a "bank" message from a mobile number is a warning sign.');
  }

  const e164 = parsed?.number ?? null;
  return {
    input: raw,
    valid: parsed?.isValid() ?? false,
    e164,
    country: parsed?.country ?? null,
    isIndian,
    lineType: parsed?.getType() ?? null,
    notes,
    communityReports: e164 ? await getReportCount('phone', e164) : 0,
  };
}

export interface UpiReport {
  vpa: string;
  handle: string;
  provider: string | null;
  knownProvider: boolean;
  suspiciousName: string[];
  notes: string[];
  communityReports: number;
}

const UPI_HANDLES: Record<string, string> = {
  okaxis: 'Google Pay (Axis)', okhdfcbank: 'Google Pay (HDFC)', okicici: 'Google Pay (ICICI)', oksbi: 'Google Pay (SBI)',
  ybl: 'PhonePe', ibl: 'PhonePe', axl: 'PhonePe', paytm: 'Paytm', ptyes: 'Paytm', ptaxis: 'Paytm', pthdfc: 'Paytm', ptsbi: 'Paytm',
  apl: 'Amazon Pay', yapl: 'Amazon Pay', upi: 'BHIM', axisbank: 'Axis Bank', icici: 'ICICI Bank', sbi: 'SBI', hdfcbank: 'HDFC Bank',
  kotak: 'Kotak', idfcbank: 'IDFC First', freecharge: 'Freecharge', jio: 'Jio', airtel: 'Airtel Payments Bank', pnb: 'PNB',
  barodampay: 'Bank of Baroda', fam: 'FamPay', slice: 'Slice', naviaxis: 'Navi', yesbank: 'Yes Bank', indus: 'IndusInd',
};

const SUSPICIOUS_UPI_WORDS = ['refund', 'kyc', 'support', 'helpdesk', 'care', 'cashback', 'lottery', 'prize', 'reward', 'govt', 'police', 'cbi', 'rbi', 'customs', 'verify', 'official', 'income', 'tax', 'courier', 'fedex', 'loan'];

export async function checkUpi(raw: string): Promise<UpiReport> {
  const vpa = raw.trim().toLowerCase();
  const [name = '', handle = ''] = vpa.split('@');
  const provider = UPI_HANDLES[handle] ?? null;
  const suspiciousName = SUSPICIOUS_UPI_WORDS.filter((w) => name.includes(w));
  const notes = [
    'You never need to enter your UPI PIN to RECEIVE money; a PIN is only needed to send.',
  ];
  if (suspiciousName.length) notes.push('Banks, government bodies and companies do not collect payments to personal UPI IDs named like "refund" or "support".');
  if (/^\d{10}$/.test(name)) notes.push('The UPI ID is a phone number, i.e. an individual\'s personal account.');
  return {
    vpa,
    handle,
    provider,
    knownProvider: provider !== null,
    suspiciousName,
    notes,
    communityReports: await getReportCount('upi', vpa),
  };
}
