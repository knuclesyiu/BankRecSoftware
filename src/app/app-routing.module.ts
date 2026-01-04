import { NgModule } from "@angular/core";
import { Routes, RouterModule } from "@angular/router";

import { HomeComponent } from "./home";
import { AuthGuard } from "./_helpers";

import { ReconComponent } from "./recon/recon.component";
import { LedgerComponent } from "./ledger/ledger.component";
import { BankstatementComponent } from "./bankstatement/bankstatement.component";
import { ReportComponent } from "./report/report.component";
import { SettingsComponent } from "./settings/settings.component";

const accountModule = () =>
  import("./account/account.module").then((x) => x.AccountModule);
const usersModule = () =>
  import("./users/users.module").then((x) => x.UsersModule);

const routes: Routes = [
  { path: "", component: HomeComponent, canActivate: [AuthGuard] },
  { path: "users", loadChildren: usersModule, canActivate: [AuthGuard] },
  { path: "account", loadChildren: accountModule },
  { path: "recon", component: ReconComponent },
  { path: "ledger", component: LedgerComponent },
  { path: "bankstatement", component: BankstatementComponent },
  { path: "report", component: ReportComponent },
  { path: "settings", component: SettingsComponent, canActivate: [AuthGuard] },

  // otherwise redirect to home
  { path: "**", redirectTo: "" },
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule],
})
export class AppRoutingModule {}
