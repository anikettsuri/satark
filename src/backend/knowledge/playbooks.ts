/**
 * Curated knowledge base of common Indian fraud patterns, written from public
 * advisories (I4C / cybercrime.gov.in, RBI, TRAI, Sanchar Saathi, PIB Fact Check).
 * The agent searches this with search_scam_patterns (keyword/BM25 retrieval).
 */
export interface Playbook {
  id: string;
  title: string;
  keywords: string[];
  howItWorks: string;
  telltaleSigns: string[];
  whatToDo: string[];
  source: { name: string; url: string };
}

const CYBERCRIME = { name: 'National Cyber Crime Reporting Portal (I4C, MHA)', url: 'https://cybercrime.gov.in' };
const RBI = { name: 'Reserve Bank of India: public awareness', url: 'https://www.rbi.org.in' };
const SANCHAR = { name: 'Sanchar Saathi (DoT): Chakshu fraud reporting', url: 'https://sancharsaathi.gov.in' };

export const PLAYBOOKS: Playbook[] = [
  {
    id: 'digital_arrest',
    title: 'Digital arrest / fake police, CBI, customs or ED call',
    keywords: ['digital arrest', 'cbi', 'police', 'customs', 'narcotics', 'ncb', 'ed', 'enforcement directorate', 'money laundering', 'drugs', 'parcel seized', 'aadhaar misused', 'video call', 'skype', 'arrest warrant', 'case registered', 'safe account', 'verification account', 'fedex parcel'],
    howItWorks: 'Caller claims to be from police/CBI/customs and says a parcel with drugs or a bank account linked to your Aadhaar is involved in a crime. They keep you on a video call ("digital arrest"), forbid you from telling family, and make you transfer money to a "safe RBI account" for "verification".',
    telltaleSigns: ['Threat of immediate arrest over a phone or video call', 'Told to stay on call and not inform anyone', 'Asked to move money to a "safe" or "verification" account', 'Fake ID cards or police-station backgrounds on video', 'Calls from international or unknown numbers claiming to be Indian agencies'],
    whatToDo: ['Hang up. There is no such thing as a "digital arrest" under Indian law; police never demand money over a call', 'Do not transfer any money', 'Call 1930 or report at cybercrime.gov.in', 'Report the number on Sanchar Saathi (Chakshu)'],
    source: CYBERCRIME,
  },
  {
    id: 'kyc_update',
    title: 'KYC update / account will be blocked',
    keywords: ['kyc', 'update kyc', 'pan', 'pan card', 'aadhaar', 'account blocked', 'account suspended', 'account will be blocked', 'yono', 'net banking', 'reward points', 'link', 'update now', 'bank account freeze', 're-kyc'],
    howItWorks: 'SMS/WhatsApp claims your bank, Paytm or SIM KYC has expired and the account will be blocked today. The link leads to a look-alike bank page that steals login, card details and OTP, or asks you to install an APK.',
    telltaleSigns: ['Deadline like "today" or "within 24 hours"', 'Link that is not the bank\'s official domain (Indian banks use .bank.in or their known domain)', 'Asks for OTP, card number, CVV or net-banking password', 'Sent from a 10-digit mobile number instead of a registered sender ID'],
    whatToDo: ['Do not click the link; open your bank app or type the official website yourself', 'Banks never ask for OTP/PIN/password over SMS, call or link', 'If details were entered, call your bank and 1930 immediately to block'],
    source: RBI,
  },
  {
    id: 'electricity_disconnection',
    title: 'Electricity bill disconnection threat',
    keywords: ['electricity', 'power', 'bijli', 'disconnected', 'disconnection', 'tonight', '9:30', 'electricity officer', 'bill not updated', 'previous month bill', 'bses', 'light will be cut'],
    howItWorks: 'Message says your power will be cut tonight because last month\'s bill was not updated, and gives an "electricity officer" number. The caller asks you to install a screen-sharing app or pay a small amount, then empties the account.',
    telltaleSigns: ['Disconnection "tonight" threat', 'Personal mobile number of an "officer"', 'Request to install AnyDesk/TeamViewer or pay through a link'],
    whatToDo: ['Check your bill only in the official discom app or website', 'Never install screen-sharing apps on a caller\'s request', 'Report at cybercrime.gov.in'],
    source: CYBERCRIME,
  },
  {
    id: 'parcel_redelivery',
    title: 'Fake courier / India Post re-delivery fee',
    keywords: ['india post', 'parcel', 'package', 'courier', 'delivery failed', 'address incomplete', 'redelivery', 'warehouse', 'shipment on hold', 'fedex', 'dhl', 'bluedart', 'customs duty', 'tracking', 'pay ₹', 'small fee'],
    howItWorks: 'SMS says your parcel is held because the address is incomplete and asks you to update it and pay a small re-delivery fee (₹25-₹50) on a look-alike page that captures card details and OTP.',
    telltaleSigns: ['You were not expecting a parcel', 'Look-alike domain with words like indiapost/redelivery/track', 'Small fee to "release" the parcel', 'Cheap TLD such as .top or .xyz'],
    whatToDo: ['Track parcels only on the official courier website using your own tracking number', 'India Post does not ask for payment through SMS links', 'Block your card via your bank if you paid'],
    source: { name: 'India Post', url: 'https://www.indiapost.gov.in' },
  },
  {
    id: 'task_job_scam',
    title: 'Part-time job / online task scam',
    keywords: ['part time job', 'work from home', 'earn', 'daily income', 'like videos', 'youtube likes', 'rate hotels', 'review', 'telegram', 'task', 'prepaid task', 'commission', 'hr', 'salary per day', '₹3000 per day', 'recharge', 'vip task'],
    howItWorks: 'Offer of easy money for liking videos or rating hotels. Small payouts build trust, then you are moved to a Telegram group and asked to "invest" in prepaid tasks; withdrawals get blocked until you pay more.',
    telltaleSigns: ['Unsolicited job offer with high daily pay for trivial work', 'Moved to Telegram/WhatsApp groups', 'Asked to pay or "recharge" to unlock tasks or withdraw earnings'],
    whatToDo: ['Never pay to get a job or to withdraw earnings', 'Stop all payments and report at cybercrime.gov.in or 1930'],
    source: CYBERCRIME,
  },
  {
    id: 'investment_trading_scam',
    title: 'Stock trading / investment group scam',
    keywords: ['stock', 'trading', 'ipo', 'guaranteed returns', 'profit', 'investment', 'crypto', 'sebi registered', 'whatsapp group', 'stock tips', 'institutional account', 'double money', 'returns', 'forex'],
    howItWorks: 'You are added to a WhatsApp/Telegram "stock tips" group run by a fake advisor. You install a fake trading app that shows big profits, but you can never withdraw and are asked for "tax" or "fees".',
    telltaleSigns: ['Guaranteed or very high returns', 'Pressure to invest quickly', 'Trading app not from a SEBI-registered broker', 'Payment to individual UPI IDs or bank accounts'],
    whatToDo: ['Verify brokers/advisers on the SEBI website', 'Never install trading apps from links or APKs', 'Report at cybercrime.gov.in'],
    source: { name: 'SEBI investor awareness', url: 'https://investor.sebi.gov.in' },
  },
  {
    id: 'upi_collect_refund',
    title: 'UPI collect request / "enter PIN to receive money"',
    keywords: ['upi', 'pin', 'upi pin', 'receive money', 'refund', 'cashback', 'collect request', 'qr code', 'scan to receive', 'payment request', 'gpay', 'phonepe', 'paytm', 'olx', 'army', 'advance'],
    howItWorks: 'Scammer sends a UPI collect request or QR code saying it will credit a refund, prize or payment for something you are selling. Entering your UPI PIN actually sends money out of your account.',
    telltaleSigns: ['Asked to enter UPI PIN or scan a QR code to RECEIVE money', 'Buyer claiming to be army/government staff paying in advance (OLX)', 'Refund or cashback from an unknown UPI ID'],
    whatToDo: ['You never need your UPI PIN to receive money', 'Decline unknown collect requests', 'Report the UPI ID in your payment app and at 1930'],
    source: { name: 'NPCI: safe UPI usage', url: 'https://www.npci.org.in' },
  },
  {
    id: 'fake_customer_care',
    title: 'Fake customer care / helpline number',
    keywords: ['customer care', 'helpline', 'toll free', 'support', 'refund process', 'anydesk', 'teamviewer', 'quicksupport', 'screen share', 'remote access', 'complaint', 'failed transaction'],
    howItWorks: 'Fake helpline numbers listed online or sent by SMS. The "agent" asks you to install a remote-access app or fill a form to process a refund, then takes over your banking apps.',
    telltaleSigns: ['Helpline found via search ads or sent by an unknown number', 'Request to install AnyDesk/TeamViewer/QuickSupport', 'Asked to share OTP or card details for a refund'],
    whatToDo: ['Get helpline numbers only from the official app or website', 'Never install remote-access apps for a caller', 'Uninstall the app, change passwords and call your bank'],
    source: RBI,
  },
  {
    id: 'lottery_prize',
    title: 'Lottery / KBC / prize scam',
    keywords: ['lottery', 'kbc', 'kaun banega crorepati', 'winner', 'prize', 'lucky draw', 'congratulations', 'won', '25 lakh', 'jio lottery', 'processing fee', 'gst on prize'],
    howItWorks: 'You are told you have won a lottery, KBC prize or lucky draw and must pay a processing fee, tax or GST to claim it. The prize never exists.',
    telltaleSigns: ['You never entered the lottery', 'Fee required to claim the prize', 'WhatsApp audio/image with logos of KBC or companies'],
    whatToDo: ['Real prizes never require an upfront payment', 'Ignore and report the number on Sanchar Saathi (Chakshu)'],
    source: SANCHAR,
  },
  {
    id: 'fake_echallan_apk',
    title: 'Fake traffic e-challan / malicious APK',
    keywords: ['challan', 'e-challan', 'traffic', 'rto', 'parivahan', 'fine', 'vahan', 'apk', 'download app', 'install', 'wedding invitation', 'pm kisan', '.apk'],
    howItWorks: 'Message claims you have an unpaid traffic challan (or shares a "wedding invitation" / government scheme file) and asks you to install an APK. The app reads your SMS, including bank OTPs, and steals money.',
    telltaleSigns: ['Asks you to download an .apk file from WhatsApp or a link', 'Challan link not on echallan.parivahan.gov.in', 'Urgent fine with a court threat'],
    whatToDo: ['Never install APK files sent on WhatsApp/SMS', 'Check challans only on echallan.parivahan.gov.in', 'If installed: turn on airplane mode, uninstall, and call your bank'],
    source: { name: 'Parivahan e-Challan', url: 'https://echallan.parivahan.gov.in' },
  },
  {
    id: 'income_tax_refund',
    title: 'Income tax refund scam',
    keywords: ['income tax', 'refund', 'itr', 'tax refund', 'approved refund', 'verify account', 'efiling', 'pan'],
    howItWorks: 'SMS says an income tax refund has been approved and asks you to verify your bank account on a link, which is a phishing page.',
    telltaleSigns: ['Link not on incometax.gov.in', 'Asks for card details or net-banking login to "receive" a refund'],
    whatToDo: ['Refunds are credited automatically to your pre-validated account', 'Check status only on incometax.gov.in'],
    source: { name: 'Income Tax Department', url: 'https://www.incometax.gov.in' },
  },
  {
    id: 'sim_swap_esim',
    title: 'SIM swap / eSIM / 5G upgrade scam',
    keywords: ['sim', 'esim', '5g upgrade', 'sim block', 'sim card', 'reply with', 'sim number', 'telecom', 'trai', 'number will be disconnected', 'press 9'],
    howItWorks: 'Caller or SMS says your SIM will be blocked by TRAI or offers a 5G/eSIM upgrade, and asks for an OTP or the 20-digit SIM number. They move your number to their device and receive your bank OTPs.',
    telltaleSigns: ['Claims TRAI will disconnect your number (TRAI does not disconnect individual numbers)', 'Asks for SIM number or OTP for an "upgrade"', 'IVR calls asking you to press 9'],
    whatToDo: ['Never share OTP or SIM number', 'Upgrade only at an official store or app', 'Report the call on Sanchar Saathi (Chakshu)'],
    source: SANCHAR,
  },
  {
    id: 'family_emergency_voice_clone',
    title: 'Family emergency / relative in trouble (AI voice clone)',
    keywords: ['son', 'daughter', 'relative', 'accident', 'hospital', 'arrested', 'police station', 'urgent money', 'friend', 'new number', 'voice', 'help me', 'dont tell'],
    howItWorks: 'A message or call (sometimes with an AI-cloned voice) from a "relative" or "friend" in an emergency asks for urgent money to a new UPI ID or account.',
    telltaleSigns: ['Message from a new or unknown number claiming to be family', 'Emergency plus request for secrecy', 'Payment to an unfamiliar UPI ID'],
    whatToDo: ['Call the person back on their known number before paying', 'Ask a question only they would know'],
    source: CYBERCRIME,
  },
  {
    id: 'loan_app',
    title: 'Instant loan app / loan harassment',
    keywords: ['instant loan', 'loan approved', 'pre-approved', 'no documents', 'low interest', 'processing fee', 'loan app', 'cibil', 'credit score'],
    howItWorks: 'Unsolicited "pre-approved loan" messages lead to illegal lending apps that take a fee, access contacts and photos, and later harass and blackmail borrowers.',
    telltaleSigns: ['Loan approved without any application', 'Upfront processing fee', 'App asks for access to contacts and gallery', 'Lender not an RBI-regulated bank or NBFC'],
    whatToDo: ['Borrow only from RBI-regulated lenders', 'Never pay an upfront fee', 'Report harassment at cybercrime.gov.in'],
    source: RBI,
  },
  {
    id: 'fake_govt_scheme',
    title: 'Fake government scheme / subsidy registration',
    keywords: ['yojana', 'scheme', 'subsidy', 'free laptop', 'free recharge', 'government', 'pm', 'registration fee', 'free scooty', 'ration', 'scholarship'],
    howItWorks: 'Viral links promise free recharge, laptops or subsidy under a "PM Yojana" and collect personal data, a registration fee, or push you to share the link further.',
    telltaleSigns: ['Scheme not found on any .gov.in website', 'Asks you to forward to 10 groups', 'Registration fee or personal data collection'],
    whatToDo: ['Verify schemes on myscheme.gov.in or with PIB Fact Check', 'Do not forward the message'],
    source: { name: 'PIB Fact Check', url: 'https://factcheck.pib.gov.in' },
  },
  {
    id: 'legitimate_bank_alert',
    title: 'How genuine bank / service messages look (not a scam pattern)',
    keywords: ['otp', 'do not share', 'debited', 'credited', 'transaction', 'a/c', 'avl bal', 'not you', 'call', 'registered sender', 'dlt', 'vm-', 'ax-', 'jd-', '-s', '-t', '1600', 'statement'],
    howItWorks: 'Genuine transactional SMS in India come from registered sender IDs (e.g. "AX-HDFCBK-S") rather than 10-digit mobile numbers, usually say "do not share OTP", and do not contain urgent threats or links to unknown domains. Banks and financial institutions use the 1600-series numbers for service calls.',
    telltaleSigns: ['Registered alphanumeric sender ID with a -S/-T/-G suffix', 'Says "never share your OTP" rather than asking for it', 'Any link points to the official domain', 'No threats, deadlines or payment requests'],
    whatToDo: ['Still avoid clicking links; use the official app when unsure', 'If a transaction was not yours, call the bank\'s official number from its app or card'],
    source: { name: 'TRAI (DLT sender IDs, 1600 series)', url: 'https://www.trai.gov.in' },
  },
];
