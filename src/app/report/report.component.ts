import { Component, OnInit } from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import { ReconService } from "../_services";
import {
  Transaction,
  BankAccount,
  ReconReport,
  UploadTemplate,
} from "../_models";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";

@Component({
  selector: "app-report",
  templateUrl: "./report.component.html",
  styleUrls: ["./report.component.css"],
})
export class ReportComponent implements OnInit {
  bankAccounts: BankAccount[] = [];
  selectedAccountId: string;
  unmatchedTransactions: Transaction[] = [];
  savedReports: ReconReport[] = [];

  ledgerTemplate: UploadTemplate;
  bankTemplate: UploadTemplate;

  // For viewing a specific report
  viewReport: ReconReport | null = null;

  // Report Breakdown
  unclearedDeposits: Transaction[] = [];
  unclearedPayments: Transaction[] = [];

  unmatchedBankDeposits: Transaction[] = [];
  unmatchedBankPayments: Transaction[] = [];

  reconciliationDiscrepancy: number = 0;
  dynamicColumns: string[] = [];

  constructor(
    private reconService: ReconService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit() {
    this.reconService.bankAccounts.subscribe((accounts) => {
      this.bankAccounts = accounts;
      if (accounts.length > 0) {
        this.selectedAccountId = accounts[0].id;
        this.loadData();
      }
    });

    this.reconService.transactions.subscribe(() => {
      this.loadData();
    });

    this.reconService.reports.subscribe(() => {
      this.loadData();
      // Check params again in case reports loaded after params
      this.checkRouteParams();
    });

    this.reconService.templates.subscribe((templates) => {
      this.ledgerTemplate = templates.find((t) => t.name === "Default Ledger");
      this.bankTemplate = templates.find((t) => t.name === "Default Bank");

      const ledgerCols = this.ledgerTemplate?.columns?.map((c) => c.name) || [];
      const bankCols = this.bankTemplate?.columns?.map((c) => c.name) || [];

      // Unique columns
      this.dynamicColumns = Array.from(new Set([...ledgerCols, ...bankCols]));
    });

    // Subscribe to query params once
    this.route.queryParams.subscribe((params) => {
      const reportId = params["id"];
      if (reportId) {
        this.loadReportById(reportId);
      } else {
        this.viewReport = null;
      }
    });
  }

  // Helper to load report by ID (used by params and manual selection)
  loadReportById(reportId: string) {
    const report = this.savedReports.find((r) => r.id === reportId);
    if (report) {
      this.viewReport = report;
      this.processReportData();
    }
  }

  // Called when reports are updated or params change
  checkRouteParams() {
    const reportId = this.route.snapshot.queryParams["id"];
    if (reportId) {
      this.loadReportById(reportId);
    }
  }

  viewReportDetails(report: ReconReport) {
    this.viewReport = report;
    this.processReportData();
    // Update URL so refresh works
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { id: report.id },
    });
  }

  processReportData() {
    if (!this.viewReport) return;

    // Use the raw unmatchedTransactions if available, otherwise fallback to legacy fields
    const allUnmatched = this.viewReport.unmatchedTransactions || [
      ...(this.viewReport.unmatchedLedger || []),
      ...(this.viewReport.unmatchedBank || []),
    ];

    console.log(
      "Processing Report Data. Total Unmatched:",
      allUnmatched.length
    );
    console.log("All Unmatched Items:", allUnmatched);

    // Ledger Items not in Bank (Outstanding)
    this.unclearedDeposits = allUnmatched.filter(
      (t) => t.source === "ledger" && Number(t.amount) >= 0
    );
    this.unclearedPayments = allUnmatched.filter(
      (t) => t.source === "ledger" && Number(t.amount) < 0
    );

    console.log("Uncleared Payments:", this.unclearedPayments);

    // Bank Items not in Ledger (Unmatched Bank)
    const bankItems = allUnmatched.filter((t) => t.source === "bank");
    this.unmatchedBankDeposits = bankItems.filter((t) => Number(t.amount) >= 0);
    this.unmatchedBankPayments = bankItems.filter((t) => Number(t.amount) < 0);

    // Calculate Discrepancy
    // Adjusted Bank = Bank Balance + Deposits - Payments (absolute)
    const totalDeposits = this.unclearedDeposits.reduce(
      (sum, t) => sum + Number(t.amount),
      0
    );
    const totalPayments = this.unclearedPayments.reduce(
      (sum, t) => sum + Number(t.amount),
      0
    ); // Negative value

    const totalBankDeposits = this.unmatchedBankDeposits.reduce(
      (sum, t) => sum + Number(t.amount),
      0
    );
    const totalBankPayments = this.unmatchedBankPayments.reduce(
      (sum, t) => sum + Number(t.amount),
      0
    ); // Negative value

    // Adjusted Bank Balance Calculation:
    // Start: Bank Balance
    // + Uncleared Deposits (Ledger)
    // + Uncleared Payments (Ledger) [Negative]
    // - Unrecorded Deposits (Bank) [Subtract because they are in Bank but not Ledger]
    // - Unrecorded Payments (Bank) [Subtract negative = Add. Because they reduced Bank but not Ledger]

    const adjustedBank =
      this.viewReport.bankTotal +
      totalDeposits +
      totalPayments -
      totalBankDeposits -
      totalBankPayments;

    this.reconciliationDiscrepancy = this.viewReport.ledgerTotal - adjustedBank;
  }

  onAccountChange(accountId: string) {
    this.selectedAccountId = accountId;
    this.loadData();
  }

  loadData() {
    if (!this.selectedAccountId) return;
    this.loadTransactions();
    this.loadReports();
  }

  loadTransactions() {
    const allTransactions = this.reconService.transactionsValue.filter(
      (t) => t.bankAccountId === this.selectedAccountId
    );
    this.unmatchedTransactions = allTransactions.filter((t) => !t.matched);
  }

  loadReports() {
    this.savedReports = this.reconService.reportsValue.filter(
      (r) => r.bankAccountId === this.selectedAccountId
    );
  }

  showDeleteModal = false;
  reportToDeleteId: string | null = null;

  deleteReport(id: string) {
    this.reportToDeleteId = id;
    this.showDeleteModal = true;
  }

  confirmDelete() {
    if (this.reportToDeleteId) {
      this.reconService.deleteReport(this.reportToDeleteId);
      this.cancelDelete();
    }
  }

  cancelDelete() {
    this.showDeleteModal = false;
    this.reportToDeleteId = null;
  }

  exportToExcel() {
    if (!this.viewReport) return;

    const accountName = this.getAccountName(this.viewReport.bankAccountId);
    const account = this.bankAccounts.find(
      (a) => a.id === this.viewReport.bankAccountId
    );
    const entityName = account?.entityName || "Unknown Entity";
    const bankName = account?.bankName || "Unknown Bank";
    const accountNumber = account?.accountNumber || "Unknown Account Number";
    const dateStr = new Date(this.viewReport.date).toLocaleDateString();

    // Dynamic Headers
    // Matches HTML: Date, Description, Remarks, [Dynamic Cols], Amount
    const headers = [
      "Date",
      "Description",
      "Remarks",
      ...this.dynamicColumns,
      "Amount",
    ];

    // Helper to map transaction to row
    const mapTransaction = (t: Transaction) => {
      const row: any[] = [
        this.formatDate(t.date),
        t.description,
        t.remark1 || "",
      ];
      // Add dynamic columns
      this.dynamicColumns.forEach((col) => {
        row.push(t.customData ? t.customData[col] : "");
      });
      // Amount
      row.push(t.amount);
      return row;
    };

    // Create data structure for Excel
    const data = [
      ["Bank Reconciliation Statement"],
      [`Entity: ${entityName}`],
      [`Bank: ${bankName}`],
      [`Account Number: ${accountNumber}`],
      [`Account Name: ${accountName}`],
      [`As at ${dateStr}`],
      [],
      // Bank Balance
      [
        "Closing balance as per bank statement",
        ...Array(headers.length - 2).fill(""),
        this.viewReport.bankTotal,
      ],
      [],
      // Headers
      headers,
      // Uncleared Deposits
      ["Uncleared deposits"],
      ...this.unclearedDeposits.map((t) => mapTransaction(t)),
      [],
      // Uncleared Payments
      ["Less: Uncleared payments"],
      ...this.unclearedPayments.map((t) => mapTransaction(t)),
      [],
      // Unrecorded Deposits (Bank)
      ["Less: Unrecorded Deposits (Bank)"],
      ...this.unmatchedBankDeposits.map((t) => mapTransaction(t)),
      [],
      // Unrecorded Payments (Bank)
      ["Add: Unrecorded Payments (Bank)"],
      ...this.unmatchedBankPayments.map((t) => mapTransaction(t)),
      [],
      // Discrepancy
      [
        "Less: Bank reconciliation discrepancy",
        ...Array(headers.length - 2).fill(""),
        this.reconciliationDiscrepancy,
      ],
      [],
      // Ledger Balance
      [
        "Closing balance as per balance sheet",
        ...Array(headers.length - 2).fill(""),
        this.viewReport.ledgerTotal,
      ],
    ];

    const ws: XLSX.WorkSheet = XLSX.utils.aoa_to_sheet(data);

    // Formatting
    // Calculate column widths
    const colWidths = [
      { wch: 15 }, // Date
      { wch: 50 }, // Description
      { wch: 25 }, // Remarks
      ...this.dynamicColumns.map(() => ({ wch: 20 })), // Dynamic Cols
      { wch: 15 }, // Amount
    ];
    ws["!cols"] = colWidths;

    // Apply number formatting to amount column (Last Column)
    const amountColIndex = headers.length - 1;
    const range = XLSX.utils.decode_range(ws["!ref"] || "A1:Z100");
    for (let R = range.s.r; R <= range.e.r; ++R) {
      const cellRef = XLSX.utils.encode_cell({ r: R, c: amountColIndex });
      if (ws[cellRef] && typeof ws[cellRef].v === "number") {
        ws[cellRef].z = '"$"#,##0.00_;\\("$"#,##0.00\\)';
      }
    }

    const wb: XLSX.WorkBook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Bank Rec");

    const excelBuffer: any = XLSX.write(wb, {
      bookType: "xlsx",
      type: "array",
    });
    this.saveAsExcelFile(excelBuffer, `BankRec_${accountName}_${dateStr}`);
  }

  exportToPdf() {
    window.print();
  }

  private saveAsExcelFile(buffer: any, fileName: string): void {
    const EXCEL_TYPE =
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=UTF-8";
    const EXCEL_EXTENSION = ".xlsx";
    const data: Blob = new Blob([buffer], { type: EXCEL_TYPE });
    saveAs(data, fileName + EXCEL_EXTENSION);
  }

  exportToCsv() {
    if (this.unmatchedTransactions.length === 0) {
      alert("No data to export");
      return;
    }

    // Collect all dynamic columns from both templates
    const ledgerCols = this.ledgerTemplate?.columns || [];
    const bankCols = this.bankTemplate?.columns || [];

    // Create a unique set of column names
    const dynamicHeaders = Array.from(
      new Set([
        ...ledgerCols.map((c) => c.name),
        ...bankCols.map((c) => c.name),
      ])
    );

    const headers = [
      "ID",
      "Date",
      "Description",
      "Amount",
      "Source",
      ...dynamicHeaders,
    ];

    const csvContent = [
      headers.join(","),
      ...this.unmatchedTransactions.map((t) => {
        const row = [t.id, t.date, `"${t.description}"`, t.amount, t.source];

        // Add dynamic column values
        dynamicHeaders.forEach((header) => {
          const val = t.customData ? t.customData[header] : "";
          row.push(val ? `"${val}"` : "");
        });

        return row.join(",");
      }),
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    if (link.download !== undefined) {
      const url = URL.createObjectURL(blob);
      link.setAttribute("href", url);
      link.setAttribute(
        "download",
        `outstanding_report_${this.selectedAccountId}.csv`
      );
      link.style.visibility = "hidden";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  }

  saveCurrentStateAsReport() {
    if (!this.selectedAccountId) return;
    if (this.unmatchedTransactions.length === 0) {
      if (!confirm("No outstanding entries. Save empty report?")) return;
    }

    const reportDate = new Date().toISOString().split("T")[0]; // Default to today

    // Calculate totals from ALL transactions for this account to get the "Closing Balance"
    // We need to fetch all transactions again to calculate the totals correctly,
    // because unmatchedTransactions only has the unmatched ones.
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

    const report: ReconReport = {
      id: "", // Will be set by service
      date: reportDate,
      created: new Date().toISOString(),
      bankAccountId: this.selectedAccountId,
      ledgerTotal: totalLedger,
      bankTotal: totalBank,
      difference: difference,
      status:
        difference === 0 ? ("Balanced" as const) : ("Unbalanced" as const),
      // Save raw unmatched transactions without adjustment
      unmatchedTransactions: JSON.parse(
        JSON.stringify(this.unmatchedTransactions)
      ),
    };

    this.reconService.saveReport(report);
    alert("Report saved successfully.");
    // Optionally navigate to the new report or just reload list
    this.loadReports();
  }

  backToList() {
    this.viewReport = null;
    this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  getAccountName(id: string): string {
    const account = this.bankAccounts.find((a) => a.id === id);
    return account
      ? `${account.name} (${account.ledgerCode})`
      : "Unknown Account";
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
}
