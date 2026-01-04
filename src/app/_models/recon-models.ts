export class Transaction {
  id: string;
  date: string;
  description: string;
  amount: number;
  matched: boolean;
  matchId?: string; // ID to group matched transactions
  importId?: string; // Reference to the import batch
  source: "ledger" | "bank";
  creationMethod?: "import" | "manual";
  bankAccountId: string; // Link to specific bank account
  remark1?: string;
  remark2?: string;
  remark3?: string;
  customData?: any;
}

export class UploadTemplate {
  id: string;
  name: string;
  type?: "ledger" | "bank";
  dateColumn: string;
  descriptionColumn: string;
  amountColumn: string;
  remark1Column?: string;
  remark2Column?: string;
  remark3Column?: string;

  // Dynamic Identification Keys for Multi-Account Upload
  identificationColumns?: { csvHeader: string; accountProperty: string }[];

  // Legacy/Fallback Keys (kept for backward compatibility in code references)
  entityCodeColumn?: string;
  ledgerCodeColumn?: string;
  currencyColumn?: string;
  bankNameColumn?: string;
  accountNumberColumn?: string;

  accountColumn?: string; // Legacy/Fallback
  columns?: { name: string; mapping: string }[];
}

export class BankAccount {
  id: string;
  name: string;
  ledgerCode: string;
  bankName?: string;
  accountNumber?: string;
  entityName?: string;
  entityCode?: string;
  currency?: string;
  uploadIdentifiers?: string[]; // Aliases for matching in upload files
}

export class ReconReport {
  id: string;
  date: string;
  created?: string; // Timestamp when the report was saved
  bankAccountId: string;
  ledgerTotal: number;
  bankTotal: number;
  difference: number;
  status: "Balanced" | "Unbalanced";
  unmatchedTransactions?: Transaction[]; // Store all unmatched transactions raw
  unmatchedLedger?: Transaction[]; // Deprecated/Optional
  unmatchedBank?: Transaction[]; // Deprecated/Optional
}

export class MatchCondition {
  ledgerColumn: string;
  bankColumn: string;
  operator: "equals" | "contains" | "fuzzy_date" | "numeric_tolerance";
  tolerance?: number;
}

export class MatchRule {
  id: string;
  name: string;
  conditions: MatchCondition[];
  priority: number;
  bankAccountId?: string; // Optional: if null, applies to all accounts
}
