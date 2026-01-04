import { Injectable } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { BehaviorSubject, Observable } from "rxjs";
import { tap } from "rxjs/operators";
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
      .get<ReconReport[]>(`${environment.apiUrl}/api/reports`)
      .subscribe((data) => this.reportsSubject.next(data || []));

    this.http
      .get<UploadTemplate[]>(`${environment.apiUrl}/api/store/uploadTemplates`)
      .subscribe((data) => this.templatesSubject.next(data || []));

    this.http
      .get<MatchRule[]>(`${environment.apiUrl}/api/store/matchRules`)
      .subscribe((data) => this.matchRulesSubject.next(data || []));
  }

  // --- Helper to save data ---
  // DEPRECATED: Do not use. Use specific REST methods instead.
  // private saveData(key: string, data: any) {
  //   this.http.post(`${environment.apiUrl}/api/store/${key}`, data).subscribe();
  // }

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
    const transactions: Transaction[] = [];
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

    this.addTransactions(transactions).subscribe();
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
    return this.http
      .put(
        `${environment.apiUrl}/api/transactions/${transaction.id}`,
        transaction
      )
      .pipe(
        tap(() => {
          const transactions = this.transactionsValue;
          const index = transactions.findIndex((x) => x.id === transaction.id);
          if (index !== -1) {
            transactions[index] = transaction;
            this.transactionsSubject.next([...transactions]);
          }
        })
      )
      .subscribe();
  }

  // clearTransactions is now handled by the RESTful method below

  matchTransactions(ids: string[]) {
    const transactions = [...this.transactionsValue];
    const matchId = (Math.random() * 100000).toString();
    const modified: Transaction[] = [];

    ids.forEach((id) => {
      const index = transactions.findIndex((x) => x.id === id);
      if (index !== -1) {
        transactions[index].matched = true;
        transactions[index].matchId = matchId;
        modified.push(transactions[index]);
      }
    });
    this.updateTransactionsBatch(modified).subscribe();
  }

  autoMatch(accountId: string) {
    const transactions = this.transactionsValue;
    const accountTransactions = transactions.filter(
      (t) => t.bankAccountId === accountId && !t.matched
    );

    const ledger = accountTransactions.filter((t) => t.source === "ledger");
    const bank = accountTransactions.filter((t) => t.source === "bank");

    let matchCount = 0;
    const modified: Transaction[] = [];
    const rules = this.matchRulesValue
      .filter((r) => !r.bankAccountId || r.bankAccountId === accountId)
      .sort((a, b) => a.priority - b.priority);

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
              modified.push(mainC, mainB);
              break; // Stop checking rules for this transaction
            }
          }
        }
      });
    }

    if (matchCount > 0) {
      this.updateTransactionsBatch(modified).subscribe();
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

  addTransactions(transactions: Transaction[]) {
    return this.http
      .post(`${environment.apiUrl}/api/transactions/batch`, transactions)
      .pipe(
        tap(() => {
          const current = this.transactionsSubject.value;
          this.transactionsSubject.next([...current, ...transactions]);
        })
      );
  }

  unmatchTransactions(matchId: string) {
    const transactions = this.transactionsValue;
    const group = transactions.filter((t) => t.matchId === matchId);

    const manualIds = group
      .filter((t) => t.creationMethod === "manual")
      .map((t) => t.id);
    const others = group.filter((t) => t.creationMethod !== "manual");

    // 1. Delete manual transactions
    if (manualIds.length > 0) {
      this.http
        .post(`${environment.apiUrl}/api/transactions/batch/delete`, {
          ids: manualIds,
        })
        .pipe(
          tap(() => {
            const current = this.transactionsSubject.value;
            this.transactionsSubject.next(
              current.filter((t) => !manualIds.includes(t.id))
            );
          })
        )
        .subscribe();
    }

    // 2. Update others to unmatched
    others.forEach((t) => {
      t.matched = false;
      t.matchId = undefined;
    });

    if (others.length > 0) {
      this.updateTransactionsBatch(others).subscribe();
    }
  }

  unmatchTransactionsBulk(matchIds: string[]) {
    const transactions = this.transactionsValue;
    const matchIdsSet = new Set(matchIds);
    const modified: Transaction[] = [];

    transactions.forEach((t) => {
      if (t.matchId && matchIdsSet.has(t.matchId)) {
        t.matched = false;
        t.matchId = undefined;
        modified.push(t);
      }
    });

    if (modified.length > 0) {
      this.updateTransactionsBatch(modified).subscribe();
    }
  }

  deleteImport(importId: string) {
    // Optimistic update
    const current = this.transactionsSubject.value;
    const transactionsToDelete = current.filter((t) => t.importId === importId);

    // Find affected match IDs to unmatch remaining partners
    const affectedMatchIds = new Set(
      transactionsToDelete
        .filter((t) => t.matched && t.matchId)
        .map((t) => t.matchId as string)
    );

    // Remove from local state
    const remaining = current.filter((t) => t.importId !== importId);

    // Unmatch partners
    const modified: Transaction[] = [];
    if (affectedMatchIds.size > 0) {
      remaining.forEach((t) => {
        if (t.matched && t.matchId && affectedMatchIds.has(t.matchId)) {
          t.matched = false;
          t.matchId = undefined;
          modified.push(t);
        }
      });
    }

    this.transactionsSubject.next(remaining);

    // Call API to delete import
    this.http
      .delete(
        `${environment.apiUrl}/api/transactions/batch/clear?importId=${importId}`
      )
      .subscribe(() => {
        // After delete, update the unmatched partners
        if (modified.length > 0) {
          this.updateTransactionsBatch(modified).subscribe();
        }
      });
  }

  deleteTransaction(id: string) {
    const transactions = this.transactionsValue;
    const transactionToDelete = transactions.find((t) => t.id === id);
    if (!transactionToDelete) return;

    // If matched, we need to unmatch the group
    if (transactionToDelete.matched && transactionToDelete.matchId) {
      this.unmatchTransactions(transactionToDelete.matchId);
    }

    // Call API
    this.http
      .delete(`${environment.apiUrl}/api/transactions/${id}`)
      .pipe(
        tap(() => {
          const current = this.transactionsSubject.value;
          this.transactionsSubject.next(current.filter((t) => t.id !== id));
        })
      )
      .subscribe();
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

  // --- RESTful Methods for Templates ---

  saveTemplate(template: UploadTemplate) {
    const templates = this.templatesValue;
    const exists = templates.find((x) => x.id === template.id);

    if (exists) {
      return this.http
        .put(`${environment.apiUrl}/api/templates/${template.id}`, template)
        .pipe(
          tap(() => {
            const index = templates.findIndex((x) => x.id === template.id);
            if (index !== -1) {
              templates[index] = template;
              this.templatesSubject.next([...templates]);
            }
          })
        );
    } else {
      return this.http
        .post(`${environment.apiUrl}/api/templates`, template)
        .pipe(
          tap(() => {
            this.templatesSubject.next([...templates, template]);
          })
        );
    }
  }

  deleteTemplate(id: string) {
    return this.http.delete(`${environment.apiUrl}/api/templates/${id}`).pipe(
      tap(() => {
        const current = this.templatesSubject.value;
        this.templatesSubject.next(current.filter((x) => x.id !== id));
      })
    );
  }

  // --- RESTful Methods for Transactions ---

  addTransaction(transaction: Transaction) {
    return this.http
      .post(`${environment.apiUrl}/api/transactions`, transaction)
      .pipe(
        tap(() => {
          const current = this.transactionsSubject.value;
          this.transactionsSubject.next([...current, transaction]);
        })
      );
  }

  updateTransactionsBatch(transactions: Transaction[]) {
    return this.http
      .put(`${environment.apiUrl}/api/transactions/batch/update`, transactions)
      .pipe(
        tap(() => {
          const current = this.transactionsSubject.value;
          transactions.forEach((t) => {
            const index = current.findIndex((x) => x.id === t.id);
            if (index !== -1) {
              current[index] = t;
            }
          });
          this.transactionsSubject.next([...current]);
        })
      );
  }

  clearTransactions(accountId: string) {
    return this.http
      .delete(
        `${environment.apiUrl}/api/transactions/batch/clear?accountId=${accountId}`
      )
      .pipe(
        tap(() => {
          const current = this.transactionsSubject.value;
          this.transactionsSubject.next(
            current.filter((x) => x.bankAccountId !== accountId)
          );
        })
      )
      .subscribe(); // Subscribe immediately as this is usually a fire-and-forget from UI
  }

  // saveBankAccounts(accounts: BankAccount[]) {
  //   this.saveData("bankAccounts", accounts);
  //   this.bankAccountsSubject.next(accounts);
  // }

  // --- RESTful Methods for Bank Accounts ---

  createBankAccount(account: BankAccount) {
    return this.http
      .post(`${environment.apiUrl}/api/bank-accounts`, account)
      .pipe(
        // Update local state on success
        tap(() => {
          const current = this.bankAccountsSubject.value;
          this.bankAccountsSubject.next([...current, account]);
        })
      );
  }

  updateBankAccount(account: BankAccount) {
    return this.http
      .put(`${environment.apiUrl}/api/bank-accounts/${account.id}`, account)
      .pipe(
        tap(() => {
          const current = this.bankAccountsSubject.value;
          const index = current.findIndex((x) => x.id === account.id);
          if (index !== -1) {
            current[index] = account;
            this.bankAccountsSubject.next([...current]);
          }
        })
      );
  }

  deleteBankAccount(id: string) {
    return this.http
      .delete(`${environment.apiUrl}/api/bank-accounts/${id}`)
      .pipe(
        tap(() => {
          const current = this.bankAccountsSubject.value;
          this.bankAccountsSubject.next(current.filter((x) => x.id !== id));
        })
      );
  }

  // --- RESTful Methods for Match Rules ---

  saveMatchRule(rule: MatchRule) {
    const rules = this.matchRulesValue;
    const exists = rules.find((x) => x.id === rule.id);

    if (exists) {
      return this.http
        .put(`${environment.apiUrl}/api/match-rules/${rule.id}`, rule)
        .pipe(
          tap(() => {
            const index = rules.findIndex((x) => x.id === rule.id);
            if (index !== -1) {
              rules[index] = rule;
              this.matchRulesSubject.next([...rules]);
            }
          })
        );
    } else {
      return this.http.post(`${environment.apiUrl}/api/match-rules`, rule).pipe(
        tap(() => {
          this.matchRulesSubject.next([...rules, rule]);
        })
      );
    }
  }

  deleteMatchRule(id: string) {
    return this.http.delete(`${environment.apiUrl}/api/match-rules/${id}`).pipe(
      tap(() => {
        const current = this.matchRulesSubject.value;
        this.matchRulesSubject.next(current.filter((x) => x.id !== id));
      })
    );
  }

  // Deprecated: Bulk Save
  // saveMatchRules(rules: MatchRule[]) {
  //   this.saveData("matchRules", rules);
  //   this.matchRulesSubject.next(rules);
  // }

  // private updateTransactions(transactions: Transaction[]) {
  //   this.saveData("transactions", transactions);
  //   this.transactionsSubject.next(transactions);
  // }

  // Report Methods
  public get reportsValue(): ReconReport[] {
    return this.reportsSubject.value;
  }

  public get matchRulesValue(): MatchRule[] {
    return this.matchRulesSubject.value;
  }

  public saveReport(report: ReconReport) {
    report.id = Date.now().toString();
    // Optimistic update
    const reports = [...this.reportsValue, report];
    this.reportsSubject.next(reports);

    this.http.post(`${environment.apiUrl}/api/reports`, report).subscribe({
      error: (err) => {
        console.error("Error saving report", err);
        // Revert on error
        this.reportsSubject.next(
          this.reportsValue.filter((r) => r.id !== report.id)
        );
      },
    });
  }

  public deleteReport(id: string) {
    const previousReports = this.reportsValue;
    const reports = previousReports.filter((x) => x.id !== id);
    this.reportsSubject.next(reports);

    this.http.delete(`${environment.apiUrl}/api/reports/${id}`).subscribe({
      error: (err) => {
        console.error("Error deleting report", err);
        // Revert
        this.reportsSubject.next(previousReports);
      },
    });
  }
}
