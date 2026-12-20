export interface CsvPreset {
  id: string;
  label: string;
  tableName: string;
  summary: string;
  rawCsv: string;
}

export const CSV_PRESETS: CsvPreset[] = [
  {
    id: 'einvoice-batch-messy',
    label: 'LHDN MyInvois Batch Export',
    tableName: 'einvoice_batch_import',
    summary:
      'Mixed RM currency symbols, DD/MM/YYYY dates, duplicate invoice ID, and an invalid buyer email address.',
    rawCsv: `Invoice No,Buyer Name,Buyer Email,Issue Date,Total Amount,Currency
INV-2026-8801,"Sri Hartamas Holdings Sdn Bhd",Finance@Hartamas.com.my,18/12/2026,"RM 14,850.00",MYR
INV-2026-8802,"Klang Valley Logistics",accounts@kvlogistics.my,19/12/2026,"RM 3,200.50",MYR
INV-2026-8802,"Klang Valley Logistics (Dup)",accounts@kvlogistics.my,19/12/2026,"RM 3,200.50",MYR
INV-2026-8803,"Penang Micro Systems",not-an-email,2026-12-20,"RM 6,420.00",MYR
INV-2026-8804,"Johor Marine Tech",billing@jmarinetech.com.my,20/12/2026,"RM 9,100.00",MYR`,
  },
  {
    id: 'property-commission-ledger',
    label: 'Property Agency Commission Sheet',
    tableName: 'agent_commission_payouts',
    summary:
      'Trailing whitespace in agent codes, negative clawback adjustment flagged as warning, and a missing required email.',
    rawCsv: `Deal Code,Agent Name,Agent Email,Closing Date,Commission Amount
DEAL-MY-104 ,Farah Nadia,FARAH.NADIA@vivaprop.my,15/12/2026,"RM 8,450.00"
DEAL-MY-105,Jason Tan,jason.tan@vivaprop.my,16/12/2026,"RM -1,200.00"
DEAL-MY-106,Lim Wei Jie,,17/12/2026,"RM 12,300.00"
DEAL-MY-107,Aiman Hakim,aiman@vivaprop.my,2026-12-18,"RM 5,900.00"`,
  },
  {
    id: 'saas-customer-migration',
    label: 'SG SaaS CRM Export (Semicolon)',
    tableName: 'sg_saas_customers',
    summary:
      'Semicolon-delimited European/CRM export with SGD currency prefixes, uppercase emails, and clean ISO normalization.',
    rawCsv: `Customer ID;Company Name;Billing Email;Renewal Date;Annual Fee
CUST-SG-201;Marina Cloud Pte Ltd;OPS@MARINACLOUD.SG;01/01/2027;SGD 18,000.00
CUST-SG-202;Bugis Fintech Labs;billing@bugisfintech.sg;15/01/2027;SGD 9,600.00
CUST-SG-203;Orchard Retail AI;Finance@OrchardAI.sg;20/01/2027;SGD 24,500.00
CUST-SG-204;Jurong Robotics;ap@jurongrobotics.sg;28/01/2027;SGD 12,000.00`,
  },
  {
    id: 'clean-payroll-ready',
    label: 'Clean Monthly Payroll Batch',
    tableName: 'monthly_payroll_runs',
    summary:
      'Already normalized ISO dates, clean decimals, unique employee IDs, and valid corporate emails scoring 100.',
    rawCsv: `Employee ID,Full Name,Work Email,Pay Date,Net Amount
EMP-1001,Daniel Chong,daniel.chong@easyflowtech.com,2026-12-25,7850.00
EMP-1002,Siti Nurhaliza,siti.n@easyflowtech.com,2026-12-25,8420.00
EMP-1003,Arjun Nair,arjun.nair@easyflowtech.com,2026-12-25,9100.00
EMP-1004,Mei Ling Tan,meiling.tan@easyflowtech.com,2026-12-25,7300.00`,
  },
];
