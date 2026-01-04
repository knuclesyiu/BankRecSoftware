import { Component, OnInit, ViewChild, ElementRef } from "@angular/core";
import { Observable, of } from "rxjs";
import { ReconService } from "../_services";
import {
  UploadTemplate,
  BankAccount,
  Transaction,
} from "../_models/recon-models";

@Component({
  selector: "app-ledger",
  templateUrl: "./ledger.component.html",
  styleUrls: ["./ledger.component.css"],
})
export class LedgerComponent implements OnInit {
  isExcelFile: boolean = true;
  spinnerEnabled: boolean = false;
  keys: string[] = [];
  dataSheet: Observable<any[]> = of([]);
  parsedData: any[] = [];
  template: UploadTemplate;
  availableTemplates: UploadTemplate[] = [];
  selectedTemplateId: string;
  bankAccounts: BankAccount[] = [];
  selectedAccountId: string;
  uploadMode: "single" | "multiple" = "single";

  @ViewChild("inputFile") inputFile: ElementRef;

  availableAccountProperties = [
    { label: "Entity Name", value: "entityName" },
    { label: "Entity Code", value: "entityCode" },
    { label: "Bank Name", value: "bankName" },
    { label: "Account Name", value: "name" },
    { label: "Account Number", value: "accountNumber" },
    { label: "Ledger Code", value: "ledgerCode" },
    { label: "Currency", value: "currency" },
  ];

  constructor(private reconService: ReconService) {}

  getPropertyLabel(value: string): string {
    const prop = this.availableAccountProperties.find((p) => p.value === value);
    return prop ? prop.label : value;
  }

  ngOnInit() {
    this.reconService.bankAccounts.subscribe((accounts) => {
      this.bankAccounts = accounts;
      if (accounts.length > 0) {
        this.selectedAccountId = accounts[0].id;
      }
    });

    this.reconService.templates.subscribe((templates) => {
      // Filter for Ledger templates or Default Ledger
      this.availableTemplates = templates.filter(
        (t) => t.type === "ledger" || t.name === "Default Ledger"
      );

      // If no templates found, create default
      if (this.availableTemplates.length === 0) {
        const defaultTemplate: UploadTemplate = {
          id: "1",
          name: "Default Ledger",
          type: "ledger",
          dateColumn: "Date",
          descriptionColumn: "Description",
          amountColumn: "Amount",
          remark1Column: "",
          remark2Column: "",
          remark3Column: "",
          accountColumn: "Account",
          columns: [],
        };
        this.availableTemplates.push(defaultTemplate);
      }

      // Select first or previously selected
      if (this.selectedTemplateId) {
        this.template =
          this.availableTemplates.find(
            (t) => t.id === this.selectedTemplateId
          ) || this.availableTemplates[0];
      } else {
        this.template = this.availableTemplates[0];
      }
      this.selectedTemplateId = this.template.id;

      this.ensureColumnsExist();
    });
  }

  onTemplateChange() {
    this.template = this.availableTemplates.find(
      (t) => t.id === this.selectedTemplateId
    );
    this.ensureColumnsExist();
  }

  ensureColumnsExist() {
    if (this.template && !this.template.columns) {
      this.template.columns = [];
      if (this.template.remark1Column)
        this.template.columns.push({
          name: "Remark 1",
          mapping: this.template.remark1Column,
        });
      if (this.template.remark2Column)
        this.template.columns.push({
          name: "Remark 2",
          mapping: this.template.remark2Column,
        });
      if (this.template.remark3Column)
        this.template.columns.push({
          name: "Remark 3",
          mapping: this.template.remark3Column,
        });
    }

    // Sync with Default Ledger columns if this is a custom template
    // We assume "Default Ledger" (id "1") holds the master column list
    const masterTemplate = this.availableTemplates.find(
      (t) => t.name === "Default Ledger"
    );
    if (masterTemplate && this.template.id !== masterTemplate.id) {
      masterTemplate.columns.forEach((masterCol) => {
        const existing = this.template.columns.find(
          (c) => c.name === masterCol.name
        );
        if (!existing) {
          this.template.columns.push({ name: masterCol.name, mapping: "" });
        }
      });
    }
  }

  saveTemplate() {
    this.reconService.saveTemplate(this.template).subscribe(() => {
      alert("Template saved!");
    });
  }

  saveAsNewTemplate() {
    const name = prompt("Enter new template name:");
    if (!name) return;

    const newTemplate: UploadTemplate = JSON.parse(
      JSON.stringify(this.template)
    );
    newTemplate.id = (Math.random() * 100000).toString();
    newTemplate.name = name;
    newTemplate.type = "ledger";

    this.reconService.saveTemplate(newTemplate);
    this.selectedTemplateId = newTemplate.id; // Will trigger selection update in subscription
    alert("New template created!");
  }

  onChange(event: any) {
    const target: DataTransfer = <DataTransfer>event.target;
    this.isExcelFile = !!target.files[0].name.match(/(.csv|.txt)/);
    if (target.files.length !== 1) throw new Error("Cannot use multiple files");

    const reader: FileReader = new FileReader();
    reader.onload = (e: any) => {
      const bstr: string = e.target.result;
      this.parseCsv(bstr);
    };
    reader.readAsText(target.files[0]);
  }

  parseCsv(csvText: string) {
    const lines = csvText.split(/\r\n|\n/);
    const result = [];

    const parseLine = (text: string) => {
      const parts = text.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/);
      return parts.map((p) => {
        let val = p.trim();
        if (val.startsWith('"') && val.endsWith('"')) {
          val = val.slice(1, -1).replace(/""/g, '"');
        }
        return val;
      });
    };

    if (lines.length === 0) return;

    const headers = parseLine(lines[0]);
    this.keys = headers;

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      const obj = {};
      const currentline = parseLine(line);

      if (currentline.length > 0) {
        for (let j = 0; j < headers.length; j++) {
          obj[headers[j]] = currentline[j] ? currentline[j] : "";
        }
        result.push(obj);
      }
    }
    this.parsedData = result;
    this.dataSheet = of(result);
  }

  mapCustomColumns(row: any, columns: { name: string; mapping: string }[]) {
    const customData = {};
    if (columns) {
      columns.forEach((col) => {
        customData[col.name] = row[col.mapping] || "";
      });
    }
    return customData;
  }

  uploadData() {
    if (this.uploadMode === "single" && !this.selectedAccountId) {
      alert("Please select a bank account first.");
      return;
    }
    if (this.parsedData.length === 0) {
      alert("No data to upload.");
      return;
    }

    const importId = `Import ${new Date().toLocaleString()}`;
    const transactions: Transaction[] = [];
    let skippedCount = 0;

    this.parsedData.forEach((row) => {
      let accountId = this.selectedAccountId;

      if (this.uploadMode === "multiple") {
        // Dynamic Identification Keys
        if (
          this.template.identificationColumns &&
          this.template.identificationColumns.length > 0
        ) {
          const account = this.bankAccounts.find((acc) => {
            // Check if ALL identification columns match this account
            return this.template.identificationColumns.every((col) => {
              const csvVal = row[col.csvHeader];
              const accVal = acc[col.accountProperty];
              // Loose equality for string/number differences
              return (
                csvVal &&
                accVal &&
                String(csvVal).trim() === String(accVal).trim()
              );
            });
          });

          if (account) {
            accountId = account.id;
          }
        } else if (
          // Legacy/Fallback: Try composite key match if no dynamic keys defined
          this.template.entityCodeColumn &&
          this.template.ledgerCodeColumn &&
          this.template.currencyColumn
        ) {
          const entityVal = row[this.template.entityCodeColumn];
          const ledgerVal = row[this.template.ledgerCodeColumn];
          const currencyVal = row[this.template.currencyColumn];

          if (entityVal && ledgerVal && currencyVal) {
            const account = this.bankAccounts.find(
              (a) =>
                a.entityCode === entityVal &&
                a.ledgerCode === ledgerVal &&
                a.currency === currencyVal
            );
            if (account) {
              accountId = account.id;
            }
          }
        }

        // Fallback to single column match if not found
        if (
          accountId === this.selectedAccountId &&
          this.template.accountColumn
        ) {
          const accountVal = row[this.template.accountColumn];
          if (accountVal) {
            const account = this.bankAccounts.find(
              (a) =>
                a.ledgerCode === accountVal ||
                a.entityCode === accountVal ||
                a.name === accountVal ||
                a.accountNumber === accountVal ||
                (a.uploadIdentifiers &&
                  a.uploadIdentifiers.includes(accountVal))
            );
            if (account) {
              accountId = account.id;
            }
          }
        }

        if (accountId === this.selectedAccountId) {
          skippedCount++;
          return; // Skip if no account found
        }
      }

      transactions.push({
        id: (Date.now() + Math.random()).toString(),
        date:
          row[this.template.dateColumn] ||
          new Date().toISOString().split("T")[0],
        description: row[this.template.descriptionColumn] || "",
        amount: parseFloat(row[this.template.amountColumn]) || 0,
        matched: false,
        source: "ledger",
        creationMethod: "import",
        bankAccountId: accountId,
        importId: importId,
        remark1: row[this.template.remark1Column] || "",
        remark2: row[this.template.remark2Column] || "",
        remark3: row[this.template.remark3Column] || "",
        customData: this.mapCustomColumns(row, this.template.columns),
      });
    });

    if (transactions.length > 0) {
      this.reconService.addTransactions(transactions).subscribe(() => {
        let msg = `Successfully uploaded ${transactions.length} transactions.`;
        if (skippedCount > 0) {
          msg += ` Skipped ${skippedCount} rows due to missing or invalid account information.`;
        }
        alert(msg);
        this.parsedData = [];
        this.dataSheet = of([]);
        this.keys = [];
        this.inputFile.nativeElement.value = "";
      });
    } else {
      alert(`No valid transactions found. Skipped ${skippedCount} rows.`);
    }
  }
}
