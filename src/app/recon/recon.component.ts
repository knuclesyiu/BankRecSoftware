import { Component, OnInit, HostListener } from "@angular/core";
import { Router } from "@angular/router";
import { forkJoin } from "rxjs";
import { ReconService } from "../_services";
import {
  Transaction,
  BankAccount,
  ReconReport,
  UploadTemplate,
} from "../_models";

@Component({
  selector: "app-recon",
  templateUrl: "./recon.component.html",
  styleUrls: ["./recon.component.css"],
})
export class ReconComponent implements OnInit {
  bankAccounts: BankAccount[] = [];
  selectedAccountId: string;

  ledgerTemplate: UploadTemplate;
  bankTemplate: UploadTemplate;

  // Raw data
  ledgerTransactions: Transaction[] = [];
  bankTransactions: Transaction[] = [];
  matchedTransactions: Transaction[] = [];

  // Filtered data
  filteredLedgerTransactions: Transaction[] = [];
  filteredBankTransactions: Transaction[] = [];

  // Filters
  ledgerFilter: string = "";
  bankFilter: string = "";

  // Sorting
  sortLedger: { column: string; direction: "asc" | "desc" }[] = [];
  sortBank: { column: string; direction: "asc" | "desc" }[] = [];

  // Selection
  selectedLedgerIds: Set<string> = new Set();
  selectedBankIds: Set<string> = new Set();
  selectedMatchIds: Set<string> = new Set();

  // Imports
  imports: any[] = [];
  selectedImport: any = null;

  // Totals
  selectedLedgerTotal: number = 0;
  selectedBankTotal: number = 0;
  difference: number = 0;

  // Display Totals
  displayLedgerTotal: number = 0;
  displayBankTotal: number = 0;
  displayDifference: number = 0;

  // Overall Totals (Matched + Unmatched)
  overallLedgerTotal: number = 0;
  overallBankTotal: number = 0;
  overallDifference: number = 0;

  viewMode: "unmatched" | "matched" = "unmatched";

  // Matched Data
  matchedGroups: Transaction[][] = [];
  filteredMatchedGroups: Transaction[][] = [];
  matchedFilter: string = "";

  showImports: boolean = false;

  // Column Resizing
  columnWidths: { [key: string]: number } = {};
  resizingColumn: string | null = null;
  startX: number = 0;
  startWidth: number = 0;

  constructor(private reconService: ReconService, private router: Router) {}

  onResizeStart(event: MouseEvent, columnKey: string) {
    event.preventDefault();
    event.stopPropagation(); // Prevent sorting when clicking resizer
    this.resizingColumn = columnKey;
    this.startX = event.clientX;

    // Get current width
    const th = (event.target as HTMLElement).closest("th");
    if (th) {
      this.startWidth = th.clientWidth;
    } else {
      this.startWidth = this.columnWidths[columnKey] || 100;
    }
  }

  @HostListener("document:mousemove", ["$event"])
  onResize(event: MouseEvent) {
    if (this.resizingColumn) {
      const offset = event.clientX - this.startX;
      this.columnWidths[this.resizingColumn] = Math.max(
        50,
        this.startWidth + offset
      );
    }
  }

  @HostListener("document:mouseup")
  onResizeEnd() {
    this.resizingColumn = null;
  }

  formatDate(dateStr: string): string {
    if (!dateStr) return "";
    // Check if it matches DD/MM/YYYY format (simple check)
    if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(dateStr)) {
      return dateStr;
    }
    // Try to parse as date
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) {
      return dateStr; // Return original if parsing fails
    }
    // Format as DD/MM/YYYY
    const day = date.getDate().toString().padStart(2, "0");
    const month = (date.getMonth() + 1).toString().padStart(2, "0");
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  }

  ngOnInit() {
    this.reconService.bankAccounts.subscribe((accounts) => {
      this.bankAccounts = accounts;
      if (accounts.length > 0 && !this.selectedAccountId) {
        this.selectedAccountId = accounts[0].id;
        this.loadTransactions();
      }
    });

    this.reconService.transactions.subscribe(() => {
      this.loadTransactions();
    });

    this.reconService.templates.subscribe((templates) => {
      this.ledgerTemplate = templates.find((t) => t.name === "Default Ledger");
      this.bankTemplate = templates.find((t) => t.name === "Default Bank");

      // Ensure columns array exists
      if (this.ledgerTemplate && !this.ledgerTemplate.columns)
        this.ledgerTemplate.columns = [];
      if (this.bankTemplate && !this.bankTemplate.columns)
        this.bankTemplate.columns = [];
    });
  }

  onAccountChange(accountId: string) {
    this.selectedAccountId = accountId;
    this.loadTransactions();
  }

  loadTransactions() {
    if (!this.selectedAccountId) return;

    const allTransactions = this.reconService.transactionsValue.filter(
      (t) => t.bankAccountId === this.selectedAccountId
    );

    // Calculate Overall Totals
    this.overallLedgerTotal = allTransactions
      .filter((t) => t.source === "ledger")
      .reduce((sum, t) => sum + Number(t.amount), 0);

    this.overallBankTotal = allTransactions
      .filter((t) => t.source === "bank")
      .reduce((sum, t) => sum + Number(t.amount), 0);

    this.overallLedgerTotal = Math.round(this.overallLedgerTotal * 100) / 100;
    this.overallBankTotal = Math.round(this.overallBankTotal * 100) / 100;
    this.overallDifference =
      Math.round((this.overallLedgerTotal - this.overallBankTotal) * 100) / 100;

    this.ledgerTransactions = allTransactions.filter(
      (t) => t.source === "ledger" && !t.matched
    );
    this.bankTransactions = allTransactions.filter(
      (t) => t.source === "bank" && !t.matched
    );
    this.matchedTransactions = allTransactions.filter((t) => t.matched);
    this.computeMatchedGroups();

    this.selectedLedgerIds.clear();
    this.selectedBankIds.clear();
    this.selectedMatchIds.clear();
    this.updateTotals();
    this.applyFilters();
    this.applyMatchedFilter();
    this.loadImports();
  }

  computeMatchedGroups() {
    const groups = {};
    this.matchedTransactions.forEach((t) => {
      if (!groups[t.matchId]) {
        groups[t.matchId] = [];
      }
      groups[t.matchId].push(t);
    });
    this.matchedGroups = Object.values(groups);
  }

  loadImports() {
    this.imports = this.reconService.getImports(this.selectedAccountId);
  }

  openImportDetails(importBatch: any) {
    this.selectedImport = importBatch;
    this.showImports = false; // Close the dropdown
  }

  closeImportDetails() {
    this.selectedImport = null;
  }

  deleteImport(importId: string) {
    if (confirm(`Are you sure you want to delete import "${importId}"?`)) {
      this.reconService.deleteImport(importId);
      this.loadImports();
      this.closeImportDetails();
    }
  }

  applyFilters() {
    this.filteredLedgerTransactions = this.filterTransactions(
      this.ledgerTransactions,
      this.ledgerFilter
    );
    this.sortTransactions(this.filteredLedgerTransactions, this.sortLedger);

    this.filteredBankTransactions = this.filterTransactions(
      this.bankTransactions,
      this.bankFilter
    );
    this.sortTransactions(this.filteredBankTransactions, this.sortBank);
    this.updateDisplayTotals();
  }

  applyMatchedFilter() {
    if (!this.matchedFilter) {
      this.filteredMatchedGroups = this.matchedGroups;
      return;
    }
    const lowerFilter = this.matchedFilter.toLowerCase();
    this.filteredMatchedGroups = this.matchedGroups.filter((group) => {
      return group.some(
        (t) =>
          t.description.toLowerCase().includes(lowerFilter) ||
          t.amount.toString().includes(lowerFilter) ||
          t.date.includes(lowerFilter) ||
          (t.remark1 && t.remark1.toLowerCase().includes(lowerFilter)) ||
          (t.remark2 && t.remark2.toLowerCase().includes(lowerFilter)) ||
          (t.remark3 && t.remark3.toLowerCase().includes(lowerFilter))
      );
    });
  }

  updateDisplayTotals() {
    const hasSelection =
      this.selectedLedgerIds.size > 0 || this.selectedBankIds.size > 0;

    if (hasSelection) {
      // Use selected totals (already calculated in updateTotals, but let's ensure consistency)
      this.displayLedgerTotal = this.selectedLedgerTotal;
      this.displayBankTotal = this.selectedBankTotal;
      this.displayDifference = this.difference;
    } else {
      // Calculate filtered totals
      this.displayLedgerTotal = this.filteredLedgerTransactions.reduce(
        (sum, t) => sum + Number(t.amount),
        0
      );
      this.displayBankTotal = this.filteredBankTransactions.reduce(
        (sum, t) => sum + Number(t.amount),
        0
      );

      this.displayLedgerTotal = Math.round(this.displayLedgerTotal * 100) / 100;
      this.displayBankTotal = Math.round(this.displayBankTotal * 100) / 100;
      this.displayDifference =
        Math.round((this.displayLedgerTotal - this.displayBankTotal) * 100) /
        100;
    }
  }

  sort(column: string, type: "ledger" | "bank", event?: MouseEvent) {
    const sortConfig = type === "ledger" ? this.sortLedger : this.sortBank;
    const shiftKey = event ? event.shiftKey : false;

    const existingIndex = sortConfig.findIndex((s) => s.column === column);

    if (shiftKey) {
      if (existingIndex !== -1) {
        // Toggle direction
        sortConfig[existingIndex].direction =
          sortConfig[existingIndex].direction === "asc" ? "desc" : "asc";
      } else {
        // Add new column
        sortConfig.push({ column, direction: "asc" });
      }
    } else {
      // Single column sort
      if (existingIndex !== -1 && sortConfig.length === 1) {
        // Toggle direction if it's the only column
        sortConfig[0].direction =
          sortConfig[0].direction === "asc" ? "desc" : "asc";
      } else {
        // Reset to single column
        if (type === "ledger") {
          this.sortLedger = [{ column, direction: "asc" }];
        } else {
          this.sortBank = [{ column, direction: "asc" }];
        }
      }
    }
    this.applyFilters();
  }

  getSortIcon(column: string, type: "ledger" | "bank"): string {
    const sortConfig = type === "ledger" ? this.sortLedger : this.sortBank;
    const index = sortConfig.findIndex((s) => s.column === column);

    if (index === -1) return "";

    const direction = sortConfig[index].direction;
    const arrow = direction === "asc" ? "▲" : "▼";

    // Only show number if there are multiple sort columns
    if (sortConfig.length > 1) {
      return `${arrow}${index + 1}`;
    }
    return arrow;
  }

  sortTransactions(
    transactions: Transaction[],
    sortConfig: { column: string; direction: "asc" | "desc" }[]
  ) {
    if (!sortConfig || sortConfig.length === 0) return;

    transactions.sort((a, b) => {
      for (const sort of sortConfig) {
        const column = sort.column;
        const direction = sort.direction;

        let valA = a[column];
        let valB = b[column];

        // Handle undefined/null values
        if (valA === undefined || valA === null) valA = "";
        if (valB === undefined || valB === null) valB = "";

        if (column === "amount") {
          valA = Number(valA);
          valB = Number(valB);
        } else if (column === "remarks") {
          // Combine remarks for sorting
          valA = `${a.remark1 || ""} ${a.remark2 || ""} ${a.remark3 || ""}`;
          valB = `${b.remark1 || ""} ${b.remark2 || ""} ${b.remark3 || ""}`;
        } else if (typeof valA === "string") {
          valA = valA.toLowerCase();
          valB = valB.toLowerCase();
        }

        if (valA < valB) {
          return direction === "asc" ? -1 : 1;
        } else if (valA > valB) {
          return direction === "asc" ? 1 : -1;
        }
      }
      return 0;
    });
  }

  filterTransactions(
    transactions: Transaction[],
    filter: string
  ): Transaction[] {
    if (!filter) return transactions;
    const lowerFilter = filter.toLowerCase();
    return transactions.filter(
      (t) =>
        t.description.toLowerCase().includes(lowerFilter) ||
        t.amount.toString().includes(lowerFilter) ||
        t.date.includes(lowerFilter) ||
        (t.creationMethod &&
          t.creationMethod.toLowerCase().includes(lowerFilter)) ||
        (t.remark1 && t.remark1.toLowerCase().includes(lowerFilter)) ||
        (t.remark2 && t.remark2.toLowerCase().includes(lowerFilter)) ||
        (t.remark3 && t.remark3.toLowerCase().includes(lowerFilter))
    );
  }

  toggleLedgerSelection(id: string) {
    if (this.selectedLedgerIds.has(id)) {
      this.selectedLedgerIds.delete(id);
    } else {
      this.selectedLedgerIds.add(id);
    }
    this.updateTotals();
  }

  toggleBankSelection(id: string) {
    if (this.selectedBankIds.has(id)) {
      this.selectedBankIds.delete(id);
    } else {
      this.selectedBankIds.add(id);
    }
    this.updateTotals();
  }

  toggleAllLedgerSelection(event: any) {
    const checked = event.target.checked;
    if (checked) {
      this.filteredLedgerTransactions.forEach((t) =>
        this.selectedLedgerIds.add(t.id)
      );
    } else {
      this.selectedLedgerIds.clear();
    }
    this.updateTotals();
  }

  toggleAllBankSelection(event: any) {
    const checked = event.target.checked;
    if (checked) {
      this.filteredBankTransactions.forEach((t) =>
        this.selectedBankIds.add(t.id)
      );
    } else {
      this.selectedBankIds.clear();
    }
    this.updateTotals();
  }

  updateTotals() {
    this.selectedLedgerTotal = this.ledgerTransactions
      .filter((t) => this.selectedLedgerIds.has(t.id))
      .reduce((sum, t) => sum + Number(t.amount), 0);

    this.selectedBankTotal = this.bankTransactions
      .filter((t) => this.selectedBankIds.has(t.id))
      .reduce((sum, t) => sum + Number(t.amount), 0);

    // Round to 2 decimal places to avoid floating point errors
    this.selectedLedgerTotal = Math.round(this.selectedLedgerTotal * 100) / 100;
    this.selectedBankTotal = Math.round(this.selectedBankTotal * 100) / 100;

    this.difference =
      Math.round((this.selectedLedgerTotal - this.selectedBankTotal) * 100) /
      100;

    this.updateDisplayTotals();
  }

  match() {
    if (this.difference !== 0) {
      if (
        !confirm(
          `The selected transactions have a difference of ${this.difference}. Are you sure you want to match them?`
        )
      ) {
        return;
      }
    }

    const idsToMatch = [
      ...Array.from(this.selectedLedgerIds),
      ...Array.from(this.selectedBankIds),
    ];
    if (idsToMatch.length > 0) {
      this.reconService.matchTransactions(idsToMatch);
    }
  }

  autoMatch() {
    const count = this.reconService.autoMatch(this.selectedAccountId);
    if (count === -1) {
      alert("No auto matching logic exists. Please contact your admin");
    } else if (count > 0) {
      alert(`Auto-matched ${count} transaction pairs.`);
    } else {
      alert("No auto-matches found.");
    }
  }

  toggleImports() {
    this.showImports = !this.showImports;
  }

  addAdjustment(source: "ledger" | "bank") {
    const amountStr = prompt("Enter Amount:");
    if (!amountStr) return;
    const amount = parseFloat(amountStr);
    if (isNaN(amount)) {
      alert("Invalid amount");
      return;
    }

    const description = prompt("Enter Description:", "Adjustment");
    if (!description) return;

    const date = new Date().toISOString().split("T")[0];

    const transaction: Transaction = {
      id: Date.now().toString(),
      date: date,
      description: description,
      amount: amount,
      matched: false,
      source: source,
      creationMethod: "manual",
      bankAccountId: this.selectedAccountId,
      remark1: "Adjustment",
    };

    this.reconService.addTransaction(transaction).subscribe();
  }

  deleteTransaction(id: string, event: Event) {
    event.stopPropagation();
    if (confirm("Are you sure you want to delete this manual adjustment?")) {
      this.reconService.deleteTransaction(id);
    }
  }

  createAdjustmentForDifference() {
    const diff = this.selectedBankTotal - this.selectedLedgerTotal;
    if (Math.abs(diff) < 0.001) {
      alert("Difference is zero. No adjustment needed.");
      return;
    }

    const description = prompt(
      `Create adjustment for difference of ${diff.toFixed(
        2
      )}? Enter Description:`,
      "Rounding Difference"
    );
    if (!description) return;

    // 1. Matched Entry (Balances the group)
    const matchedId = Date.now().toString();
    const matchedTransaction: Transaction = {
      id: matchedId,
      date: new Date().toISOString().split("T")[0],
      description: description,
      amount: Math.round(diff * 100) / 100,
      matched: false,
      source: "ledger",
      creationMethod: "manual",
      bankAccountId: this.selectedAccountId,
      remark1: "Adjustment (Matched)",
    };

    // 2. Unmatched Entry (Reverse sign, remains outstanding)
    const unmatchedId = (Date.now() + 1).toString();
    const unmatchedTransaction: Transaction = {
      id: unmatchedId,
      date: new Date().toISOString().split("T")[0],
      description: description,
      amount: Math.round(diff * -1 * 100) / 100,
      matched: false,
      source: "ledger",
      creationMethod: "manual",
      bankAccountId: this.selectedAccountId,
      remark1: "Adjustment (Contra)",
    };

    // Capture selected IDs BEFORE adding new transactions
    const idsToMatch = [
      ...Array.from(this.selectedLedgerIds),
      ...Array.from(this.selectedBankIds),
    ];

    forkJoin([
      this.reconService.addTransaction(matchedTransaction),
      this.reconService.addTransaction(unmatchedTransaction),
    ]).subscribe(() => {
      // Match the originally selected transactions PLUS the balancing entry
      idsToMatch.push(matchedId);
      this.reconService.matchTransactions(idsToMatch);
    });
  }

  private generateCsvData(source: "ledger" | "bank"): string {
    // Moved to SettingsComponent but kept here if needed or can be removed if unused
    // For now, I'll remove the implementation to avoid confusion, or just delete the method if it's private and unused.
    // Since I removed the caller, I should remove this method too.
    return "";
  }

  private downloadCsv(content: string, filename: string) {
    // Moved to SettingsComponent
  }

  showSaveReportModal: boolean = false;
  reportDate: string;

  openSaveReportModal() {
    this.reportDate = new Date().toISOString().split("T")[0];
    this.showSaveReportModal = true;
  }

  closeSaveReportModal() {
    this.showSaveReportModal = false;
  }

  saveReconciliation() {
    if (!this.selectedAccountId) return;

    // Calculate totals from ALL transactions (matched + unmatched)
    const allTransactions = this.reconService.transactionsValue.filter(
      (t) => t.bankAccountId === this.selectedAccountId
    );

    const totalLedger = allTransactions
      .filter((t) => t.source === "ledger")
      .reduce((sum, t) => sum + Number(t.amount), 0);

    const totalBank = allTransactions
      .filter((t) => t.source === "bank")
      .reduce((sum, t) => sum + Number(t.amount), 0);

    const difference = Math.round((totalLedger - totalBank) * 100) / 100;

    // Get fresh list of unmatched transactions directly from source
    // This ensures we capture any recently added adjustments even if the UI hasn't fully refreshed
    const unmatchedLedger = allTransactions.filter(
      (t) => t.source === "ledger" && !t.matched
    );
    const unmatchedBank = allTransactions.filter(
      (t) => t.source === "bank" && !t.matched
    );

    const report: ReconReport = {
      id: "", // Will be set by service
      date: this.reportDate || new Date().toISOString(),
      created: new Date().toISOString(),
      bankAccountId: this.selectedAccountId,
      ledgerTotal: totalLedger,
      bankTotal: totalBank,
      difference: difference,
      status:
        difference === 0 ? ("Balanced" as const) : ("Unbalanced" as const),
      unmatchedTransactions: [
        ...JSON.parse(JSON.stringify(unmatchedLedger)),
        ...JSON.parse(JSON.stringify(unmatchedBank)),
      ],
    };

    this.reconService.saveReport(report);
    this.closeSaveReportModal();
    this.router.navigate(["/report"], { queryParams: { id: report.id } });
  }

  unmatch(matchId: string) {
    if (matchId) {
      this.reconService.unmatchTransactions(matchId);
    }
  }

  toggleMatchSelection(matchId: string) {
    if (this.selectedMatchIds.has(matchId)) {
      this.selectedMatchIds.delete(matchId);
    } else {
      this.selectedMatchIds.add(matchId);
    }
  }

  unmatchSelected() {
    if (this.selectedMatchIds.size === 0) return;

    if (
      confirm(
        `Are you sure you want to unmatch ${this.selectedMatchIds.size} groups?`
      )
    ) {
      this.reconService.unmatchTransactionsBulk(
        Array.from(this.selectedMatchIds)
      );
      this.selectedMatchIds.clear();
    }
  }
}
