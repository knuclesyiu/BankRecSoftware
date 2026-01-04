import { Injectable } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { BehaviorSubject, Observable } from "rxjs";
import { environment } from "../../environment";
import {
  Transaction,
  UploadTemplate,
  BankAccount,
  ReconReport,
  MatchRule,
} from "../_models";

@Injectable({ providedIn: "root" })
export class ReconService {
  private transactionsSubject: BehaviorSubject<Transaction[]>;
  public transactions: Observable<Transaction[]>;

  private reportsSubject: BehaviorSubject<ReconReport[]>;
  public reports: Observable<ReconReport[]>;

  private templatesSubject: BehaviorSubject<UploadTemplate[]>;
  public templates: Observable<UploadTemplate[]>;

  private bankAccountsSubject: BehaviorSubject<BankAccount[]>;
  public bankAccounts: Observable<BankAccount[]>;

  private matchRulesSubject: BehaviorSubject<MatchRule[]>;
  public matchRules: Observable<MatchRule[]>;

  constructor(private http: HttpClient) {
    // Initialize Subjects with empty data first
    this.bankAccountsSubject = new BehaviorSubject<BankAccount[]>([]);
    this.bankAccounts = this.bankAccountsSubject.asObservable();

    this.transactionsSubject = new BehaviorSubject<Transaction[]>([]);
    this.transactions = this.transactionsSubject.asObservable();

    this.reportsSubject = new BehaviorSubject<ReconReport[]>([]);
    this.reports = this.reportsSubject.asObservable();

    this.templatesSubject = new BehaviorSubject<UploadTemplate[]>([]);
    this.templates = this.templatesSubject.asObservable();

    this.matchRulesSubject = new BehaviorSubject<MatchRule[]>([]);
    this.matchRules = this.matchRulesSubject.asObservable();

    // Load data from Server
    this.loadAllData();
  }

  private loadAllData() {
    this.http
      .get<BankAccount[]>(`${environment.apiUrl}/api/store/bankAccounts`)
      .subscribe((data) => this.bankAccountsSubject.next(data || []));

    this.http
      .get<Transaction[]>(`${environment.apiUrl}/api/store/transactions`)
      .subscribe((data) => this.transactionsSubject.next(data || []));

    this.http
      .get<ReconReport[]>(`${environment.apiUrl}/api/store/reconReports`)
      .subscribe((data) => this.reportsSubject.next(data || []));

    this.http
      .get<UploadTemplate[]>(`${environment.apiUrl}/api/store/uploadTemplates`)
      .subscribe((data) => this.templatesSubject.next(data || []));

    this.http
      .get<MatchRule[]>(`${environment.apiUrl}/api/store/matchRules`)
      .subscribe((data) => this.matchRulesSubject.next(data || []));
  }

  // --- Helper to save data ---
  private saveData(key: string, data: any) {
    this.http.post(`${environment.apiUrl}/api/store/${key}`, data).subscribe();
  }

  private generateDummyAccounts(): BankAccount[] {
    const accounts = [];
    for (let i = 1; i <= 20; i++) {
      accounts.push({
        id: i.toString(),
        name: `Bank Account ${i}`,
        ledgerCode: `L${1000 + i}`,
      });
    }
    return accounts;
  }

  public generateDummyData(accountId: string) {
    const transactions = this.transactionsValue;
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - 1);
    const importId = `Import ${new Date().toLocaleString()}`;

    // Generate 50 matched pairs
    for (let i = 0; i < 50; i++) {
      const date = new Date(startDate);
      date.setDate(date.getDate() + Math.floor(Math.random() * 30));
      const dateStr = date.toISOString().split("T")[0];
      const amount = Math.round((Math.random() * 2000 - 1000) * 100) / 100;

      // Ledger side
      transactions.push({
        id: `L-${Date.now()}-${i}`,
        date: dateStr,
        description: `Ledger Entry ${i + 1} (Matchable)`,
        amount: amount,
        matched: false,
        source: "ledger",
        bankAccountId: accountId,
        remark1: "Generated Match",
        importId: importId,
      });

      // Bank side (Exact match)
      transactions.push({
        id: `B-${Date.now()}-${i}`,
        date: dateStr,
        description: `Bank Entry ${i + 1} (Matchable)`,
        amount: amount,
        matched: false,
        source: "bank",
        bankAccountId: accountId,
        remark1: "Generated Match",
        importId: importId,
      });
    }

    // Generate 25 unmatched Ledger entries
    for (let i = 50; i < 75; i++) {
      const date = new Date(startDate);
      date.setDate(date.getDate() + Math.floor(Math.random() * 30));
      const amount = Math.round((Math.random() * 2000 - 1000) * 100) / 100;

      transactions.push({
        id: `L-${Date.now()}-${i}`,
        date: date.toISOString().split("T")[0],
        description: `Ledger Entry ${i + 1} (Unmatched)`,
        amount: amount,
        matched: false,
        source: "ledger",
        bankAccountId: accountId,
        remark1: "Generated Unmatched",
        importId: importId,
      });
    }

    // Generate 25 unmatched Bank entries
    for (let i = 50; i < 75; i++) {
      const date = new Date(startDate);
      date.setDate(date.getDate() + Math.floor(Math.random() * 30));
      const amount = Math.round((Math.random() * 2000 - 1000) * 100) / 100;

      transactions.push({
        id: `B-${Date.now()}-${i}`,
        date: date.toISOString().split("T")[0],
        description: `Bank Entry ${i + 1} (Unmatched)`,
        amount: amount,
        matched: false,
        source: "bank",
        bankAccountId: accountId,
        remark1: "Generated Unmatched",
        importId: importId,
      });
    }

    this.updateTransactions(transactions);
  }

  public get transactionsValue(): Transaction[] {
    return this.transactionsSubject.value;
  }

  public get templatesValue(): UploadTemplate[] {
    return this.templatesSubject.value;
  }

  public get bankAccountsValue(): BankAccount[] {
    return this.bankAccountsSubject.value;
  }

  updateTransaction(transaction: Transaction) {
    const transactions = this.transactionsValue;
    const index = transactions.findIndex((x) => x.id === transaction.id);
    transactions[index] = transaction;
    this.updateTransactions(transactions);
  }

  clearTransactions(accountId: string) {
    let transactions = this.transactionsValue;
    transactions = transactions.filter((t) => t.bankAccountId !== accountId);
    this.updateTransactions(transactions);
  }

  matchTransactions(ids: string[]) {
    const transactions = this.transactionsValue;
    const matchId = (Math.random() * 100000).toString();

    ids.forEach((id) => {
      const index = transactions.findIndex((x) => x.id === id);
      if (index !== -1) {
        transactions[index].matched = true;
        transactions[index].matchId = matchId;
      }
    });
    this.updateTransactions(transactions);
  }

  autoMatch(accountId: string) {
    const transactions = this.transactionsValue;
    const accountTransactions = transactions.filter(
      (t) => t.bankAccountId === accountId && !t.matched
    );

    const ledger = accountTransactions.filter((t) => t.source === "ledger");
    const bank = accountTransactions.filter((t) => t.source === "bank");

    let matchCount = 0;
    const rules = this.matchRulesValue.sort((a, b) => a.priority - b.priority);

    // If no rules, return -1 to indicate no logic exists
    if (rules.length === 0) {
      return -1;
    } else {
      // Use Configured Rules
      ledger.forEach((c) => {
        if (c.matched) return;

        // Try each rule in order
        for (const rule of rules) {
          const bIndex = bank.findIndex((b) => {
            if (b.matched) return false;

            // Check all conditions in the rule
            return rule.conditions.every((cond) => {
              const lVal = this.getValue(c, cond.ledgerColumn);
              const bVal = this.getValue(b, cond.bankColumn);

              if (cond.operator === "equals") {
                return lVal == bVal; // Loose equality for string/number mix
              } else if (cond.operator === "contains") {
                return String(lVal)
                  .toLowerCase()
                  .includes(String(bVal).toLowerCase());
              } else if (cond.operator === "numeric_tolerance") {
                const diff = Math.abs(Number(lVal) - Number(bVal));
                return diff <= (cond.tolerance || 0);
              } else if (cond.operator === "fuzzy_date") {
                const d1 = new Date(lVal);
                const d2 = new Date(bVal);
                const diffTime = Math.abs(d2.getTime() - d1.getTime());
                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                return diffDays <= (cond.tolerance || 0);
              }
              return false;
            });
          });

          if (bIndex !== -1) {
            const b = bank[bIndex];
            const matchId = (Math.random() * 100000).toString();

            const mainC = transactions.find((t) => t.id === c.id);
            const mainB = transactions.find((t) => t.id === b.id);

            if (mainC && mainB) {
              mainC.matched = true;
              mainC.matchId = matchId;
              mainB.matched = true;
              mainB.matchId = matchId;

              c.matched = true;
              bank[bIndex].matched = true;
              matchCount++;
              break; // Stop checking rules for this transaction
            }
          }
        }
      });
    }

    if (matchCount > 0) {
      this.updateTransactions(transactions);
    }
    return matchCount;
  }

  private getValue(t: Transaction, col: string): any {
    if (col === "amount") return t.amount;
    if (col === "date") return t.date;
    if (col === "description") return t.description;
    if (t.customData && t.customData[col]) return t.customData[col];
    return "";
  }

  addTransaction(transaction: Transaction) {
    const transactions = this.transactionsValue;
    transaction.id = (Math.random() * 100000).toString();
    transactions.push(transaction);
    this.updateTransactions(transactions);
  }

  addTransactions(newTransactions: Transaction[]) {
    const transactions = this.transactionsValue;
    newTransactions.forEach((t) => {
      t.id = (Math.random() * 1000000).toString();
    });
    transactions.push(...newTransactions);
    this.updateTransactions(transactions);
  }

  unmatchTransactions(matchId: string) {
    const transactions = this.transactionsValue;
    transactions.forEach((t) => {
      if (t.matchId === matchId) {
        t.matched = false;
        t.matchId = undefined;
      }
    });
    this.updateTransactions(transactions);
  }

  unmatchTransactionsBulk(matchIds: string[]) {
    const transactions = this.transactionsValue;
    const matchIdsSet = new Set(matchIds);
    transactions.forEach((t) => {
      if (t.matchId && matchIdsSet.has(t.matchId)) {
        t.matched = false;
        t.matchId = undefined;
      }
    });
    this.updateTransactions(transactions);
  }

  deleteImport(importId: string) {
    let transactions = this.transactionsValue;

    // Find transactions to delete
    const transactionsToDelete = transactions.filter(
      (t) => t.importId === importId
    );

    // Find affected match IDs
    const affectedMatchIds = new Set(
      transactionsToDelete
        .filter((t) => t.matched && t.matchId)
        .map((t) => t.matchId as string)
    );

    // Remove transactions
    transactions = transactions.filter((t) => t.importId !== importId);

    // Unmatch remaining transactions that were part of affected groups
    if (affectedMatchIds.size > 0) {
      transactions.forEach((t) => {
        if (t.matched && t.matchId && affectedMatchIds.has(t.matchId)) {
          t.matched = false;
          t.matchId = undefined;
        }
      });
    }

    this.updateTransactions(transactions);
  }

  deleteTransaction(id: string) {
    let transactions = this.transactionsValue;
    const transactionToDelete = transactions.find((t) => t.id === id);
    if (!transactionToDelete) return;

    // If matched, we need to unmatch the group
    if (transactionToDelete.matched && transactionToDelete.matchId) {
      const matchId = transactionToDelete.matchId;
      transactions.forEach((t) => {
        if (t.matchId === matchId) {
          t.matched = false;
          t.matchId = undefined;
        }
      });
    }

    transactions = transactions.filter((t) => t.id !== id);
    this.updateTransactions(transactions);
  }

  getImports(accountId: string): any[] {
    const transactions = this.transactionsValue.filter(
      (t) => t.bankAccountId === accountId && t.importId
    );

    const importMap = new Map<
      string,
      { id: string; source: string; count: number }
    >();

    transactions.forEach((t) => {
      if (!importMap.has(t.importId)) {
        importMap.set(t.importId, {
          id: t.importId,
          source: t.source,
          count: 0,
        });
      }
      const batch = importMap.get(t.importId);
      batch.count++;
    });

    return Array.from(importMap.values());
  }

  saveTemplate(template: UploadTemplate) {
    const templates = this.templatesValue;
    const index = templates.findIndex((x) => x.id === template.id);
    if (index !== -1) {
      templates[index] = template;
    } else {
      template.id = (Math.random() * 10000).toString();
      templates.push(template);
    }
    this.saveData("uploadTemplates", templates);
    this.templatesSubject.next(templates);
  }

  saveBankAccounts(accounts: BankAccount[]) {
    this.saveData("bankAccounts", accounts);
    this.bankAccountsSubject.next(accounts);
  }

  saveMatchRules(rules: MatchRule[]) {
    this.saveData("matchRules", rules);
    this.matchRulesSubject.next(rules);
  }

  private updateTransactions(transactions: Transaction[]) {
    this.saveData("transactions", transactions);
    this.transactionsSubject.next(transactions);
  }

  // Report Methods
  public get reportsValue(): ReconReport[] {
    return this.reportsSubject.value;
  }

  public get matchRulesValue(): MatchRule[] {
    return this.matchRulesSubject.value;
  }

  public saveReport(report: ReconReport) {
    const reports = this.reportsValue;
    report.id = Date.now().toString();
    reports.push(report);
    this.saveData("reconReports", reports);
    this.reportsSubject.next(reports);
  }

  public deleteReport(id: string) {
    let reports = this.reportsValue;
    reports = reports.filter((x) => x.id !== id);
    this.saveData("reconReports", reports);
    this.reportsSubject.next(reports);
  }
}
