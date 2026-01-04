import { Component, OnInit } from "@angular/core";
import { Router } from "@angular/router";
import { first } from "rxjs/operators";
import { forkJoin } from "rxjs";
import { saveAs } from "file-saver";
import { HttpClient } from "@angular/common/http";
import { environment } from "../../environment";
import { AccountService, ReconService } from "../_services";
import {
  UploadTemplate,
  BankAccount,
  MatchRule,
  MatchCondition,
} from "../_models";

@Component({
  templateUrl: "settings.component.html",
})
export class SettingsComponent implements OnInit {
  users = null;
  ledgerTemplate: UploadTemplate;
  bankTemplate: UploadTemplate;
  bankAccounts: BankAccount[] = [];
  matchRules: MatchRule[] = [];
  activeTab = "users";
  selectedAccountId: string;
  currentUser: any;

  // Available columns for matching
  availableLedgerColumns: string[] = [];
  availableBankColumns: string[] = [];

  availableAccountProperties = [
    { label: "Entity Name", value: "entityName" },
    { label: "Entity Code", value: "entityCode" },
    { label: "Bank Name", value: "bankName" },
    { label: "Account Name", value: "name" },
    { label: "Account Number", value: "accountNumber" },
    { label: "Ledger Code", value: "ledgerCode" },
    { label: "Currency", value: "currency" },
  ];

  constructor(
    private accountService: AccountService,
    private reconService: ReconService,
    private http: HttpClient,
    private router: Router
  ) {
    this.currentUser = this.accountService.userValue;
  }

  ngOnInit() {
    if (this.currentUser.role !== "admin") {
      this.router.navigate(["/"]);
      return;
    }

    if (this.currentUser.role === "admin") {
      this.loadUsers();
    } else {
      this.activeTab = "templates";
    }
    this.loadTemplates();
    this.loadBankAccounts();
    this.loadMatchRules();
  }

  loadMatchRules() {
    this.reconService.matchRules.subscribe((rules) => {
      this.matchRules = JSON.parse(JSON.stringify(rules));
    });
  }

  loadTemplates() {
    this.reconService.templates.subscribe((templates) => {
      this.ledgerTemplate = templates.find((t) => t.name === "Default Ledger");
      this.bankTemplate = templates.find((t) => t.name === "Default Bank");
      this.updateAvailableColumns();
    });
  }

  updateAvailableColumns() {
    this.availableLedgerColumns = ["date", "amount", "description"];
    if (this.ledgerTemplate?.columns) {
      this.availableLedgerColumns.push(
        ...this.ledgerTemplate.columns.map((c) => c.name)
      );
    }

    this.availableBankColumns = ["date", "amount", "description"];
    if (this.bankTemplate?.columns) {
      this.availableBankColumns.push(
        ...this.bankTemplate.columns.map((c) => c.name)
      );
    }
  }

  addMatchRule() {
    const newRule: MatchRule = {
      id: (Math.random() * 100000).toString(),
      name: "New Rule",
      priority: this.matchRules.length + 1,
      conditions: [],
    };
    this.reconService.saveMatchRule(newRule).subscribe(() => {
      // View updates via subscription
    });
  }

  deleteMatchRule(index: number) {
    const rule = this.matchRules[index];
    if (confirm("Are you sure you want to delete this rule?")) {
      this.reconService.deleteMatchRule(rule.id).subscribe(() => {
        // View updates via subscription
      });
    }
  }

  saveMatchRule(rule: MatchRule) {
    this.reconService.saveMatchRule(rule).subscribe(() => {
      alert("Rule saved successfully");
    });
  }

  addCondition(rule: MatchRule) {
    rule.conditions.push({
      ledgerColumn: "amount",
      bankColumn: "amount",
      operator: "equals",
    });
    // Auto-save to persist the new condition structure
    this.reconService.saveMatchRule(rule).subscribe();
  }

  deleteCondition(rule: MatchRule, index: number) {
    rule.conditions.splice(index, 1);
    this.reconService.saveMatchRule(rule).subscribe();
  }

  updateCsvHeader(col: any) {
    const prop = this.availableAccountProperties.find(
      (p) => p.value === col.accountProperty
    );
    if (prop) {
      col.csvHeader = prop.label;
    }
  }

  addIdentificationColumn(template: UploadTemplate) {
    if (!template.identificationColumns) {
      template.identificationColumns = [];
    }
    template.identificationColumns.push({ csvHeader: "", accountProperty: "" });
  }

  removeIdentificationColumn(template: UploadTemplate, index: number) {
    if (template.identificationColumns) {
      template.identificationColumns.splice(index, 1);
    }
  }

  loadBankAccounts() {
    this.reconService.bankAccounts.subscribe((accounts) => {
      // Clone to avoid direct mutation before save
      this.bankAccounts = JSON.parse(JSON.stringify(accounts));
      this.bankAccounts.forEach((acc: any) => {
        acc._uploadIdentifiersStr = acc.uploadIdentifiers
          ? acc.uploadIdentifiers.join(", ")
          : "";
      });
      if (this.bankAccounts.length > 0 && !this.selectedAccountId) {
        this.selectedAccountId = this.bankAccounts[0].id;
      }
    });
  }

  addAccount() {
    const newAccount: BankAccount = {
      id: (Math.random() * 100000).toString(),
      name: "New Account",
      ledgerCode: "",
      bankName: "",
      accountNumber: "",
      entityName: "",
      entityCode: "",
      currency: "",
      uploadIdentifiers: [],
    };

    this.reconService.createBankAccount(newAccount).subscribe(() => {
      // Local state is updated by the service via tap()
      // We just need to ensure the view reflects it, which it should via subscription
    });
  }

  deleteAccount(id: string) {
    const account = this.bankAccounts.find((x) => x.id === id);
    const name = account ? account.name : "this account";
    if (
      confirm(
        `WARNING: You are about to delete ${name}.\n\nThis action will be saved IMMEDIATELY and cannot be undone.\n\nAre you sure you want to proceed?`
      )
    ) {
      this.reconService.deleteBankAccount(id).subscribe(() => {
        // Success
      });
    }
  }

  saveAccount(account: any) {
    const accToSave = { ...account };
    if (accToSave._uploadIdentifiersStr !== undefined) {
      accToSave.uploadIdentifiers = accToSave._uploadIdentifiersStr
        .split(",")
        .map((s: string) => s.trim())
        .filter((s: string) => s.length > 0);
      delete accToSave._uploadIdentifiersStr;
    }

    this.reconService.updateBankAccount(accToSave).subscribe(() => {
      alert("Account saved successfully!");
    });
  }

  loadUsers() {
    this.accountService
      .getAll()
      .pipe(first())
      .subscribe((users) => (this.users = users));
  }

  deleteUser(id: string) {
    const user = this.users.find((x) => x.id === id);
    user.isDeleting = true;
    this.accountService
      .delete(id)
      .pipe(first())
      .subscribe(() => {
        this.users = this.users.filter((x) => x.id !== id);
      });
  }

  saveTemplates() {
    this.ledgerTemplate.type = "ledger";
    this.bankTemplate.type = "bank";
    forkJoin([
      this.reconService.saveTemplate(this.ledgerTemplate),
      this.reconService.saveTemplate(this.bankTemplate),
    ]).subscribe(() => {
      alert("Templates saved successfully");
    });
  }

  addColumn(template: UploadTemplate) {
    if (!template.columns) template.columns = [];
    template.columns.push({ name: "New Column", mapping: "" });
  }

  removeColumn(template: UploadTemplate, index: number) {
    template.columns.splice(index, 1);
  }
  downloadSampleData() {
    const ledgerData = this.generateCsvData("ledger");
    const bankData = this.generateCsvData("bank");

    this.downloadCsv(ledgerData, "sample_ledger.csv");
    this.downloadCsv(bankData, "sample_bank.csv");
  }

  clearData() {
    if (!this.selectedAccountId) return;
    if (
      confirm(
        "Are you sure you want to delete ALL transactions for this account? This cannot be undone."
      )
    ) {
      this.reconService.clearTransactions(this.selectedAccountId);
      alert("Transactions cleared.");
    }
  }

  private generateCsvData(source: "ledger" | "bank"): string {
    const template =
      source === "ledger" ? this.ledgerTemplate : this.bankTemplate;

    const headers = [
      template.dateColumn || "Date",
      template.descriptionColumn || "Description",
      template.amountColumn || "Amount",
    ];

    if (template.columns && template.columns.length > 0) {
      template.columns.forEach((col) => {
        if (col.mapping) headers.push(col.mapping);
      });
    } else {
      headers.push("Remark 1", "Remark 2", "Remark 3");
    }

    let csvContent = headers.join(",") + "\n";

    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - 1);

    for (let i = 0; i < 50; i++) {
      const date = new Date(startDate);
      date.setDate(date.getDate() + Math.floor(Math.random() * 30));
      const dateStr = date.toISOString().split("T")[0];
      const amount = Math.round((Math.random() * 2000 - 1000) * 100) / 100;
      const description = `${source === "ledger" ? "Ledger" : "Bank"} Entry ${
        i + 1
      }`;

      const row = [dateStr, description, amount];

      if (template.columns && template.columns.length > 0) {
        template.columns.forEach((col, idx) => {
          if (col.mapping) row.push(`${col.name} ${i}`);
        });
      } else {
        row.push(`Remark 1-${i}`, `Remark 2-${i}`, `Remark 3-${i}`);
      }

      csvContent += row.join(",") + "\n";
    }

    return csvContent;
  }

  private downloadCsv(content: string, filename: string) {
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    if (link.download !== undefined) {
      const url = URL.createObjectURL(blob);
      link.setAttribute("href", url);
      link.setAttribute("download", filename);
      link.style.visibility = "hidden";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  }

  downloadBackup() {
    this.http
      .get(`${environment.apiUrl}/api/backup`, { responseType: "blob" })
      .subscribe((blob) => {
        saveAs(
          blob,
          `bankrec-backup-${new Date().toISOString().split("T")[0]}.db`
        );
      });
  }

  restoreBackup(event: any) {
    const file = event.target.files[0];
    if (!file) return;

    if (
      !confirm(
        "WARNING: This will overwrite the current database with the backup. All current data will be lost. Are you sure?"
      )
    ) {
      return;
    }

    const formData = new FormData();
    formData.append("backupFile", file);

    this.http.post(`${environment.apiUrl}/api/restore`, formData).subscribe(
      (res: any) => {
        alert("Database restored successfully! The page will now reload.");
        window.location.reload();
      },
      (err) => {
        alert(
          "Error restoring database: " + (err.error?.message || err.message)
        );
        console.error(err);
      }
    );
  }
}
