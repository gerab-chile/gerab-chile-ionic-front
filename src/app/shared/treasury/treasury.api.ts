import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, map, Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createDuesPaymentConfirmation,
  createDuesPaymentRejection,
  createDuesPaymentVoid,
  createFundAllocations,
  createFundClose,
  createFundReopen,
  createFundReport,
  createFundReportAttachments,
  createFundReportDecision,
  createFundReportRefresh,
  createFundReportReopen,
  createFundReportSubmission,
  createFundReportVoid,
  createMyDuesPayment,
  createMyDuesPaymentWithdrawal,
  createTreasuryAccount,
  createTreasuryAccountArchive,
  createTreasuryAccountRestore,
  createTreasuryCategory,
  createTreasuryCategoryArchive,
  createTreasuryCategoryRestore,
  createTreasuryDuesExemption,
  createTreasuryDuesExemptionRemoval,
  createTreasuryDuesPayment,
  createTreasuryDuesReminder,
  createTreasuryFileUpload,
  createTreasuryFund,
  createTreasuryMonthClose,
  createTreasuryMonthReopen,
  createTreasuryMovement,
  createTreasuryMovementVoid,
  createTreasuryTransfer,
  deleteFundAllocation,
  exportFundReport,
  exportTreasuryDues,
  exportTreasuryLedger,
  findAllTreasuries,
  findAllTreasuryAccounts,
  findAllTreasuryPendingExpenses,
  createTreasuryPendingExpenseAcceptance,
  createTreasuryPendingExpenseDismissal,
  findAllTreasuryCategories,
  findAllTreasuryDuesPayments,
  findAllTreasuryFunds,
  findAllTreasuryMonths,
  findAllTreasuryMovements,
  findFirefighterDues,
  findFund,
  findFundReport,
  findMyDues,
  findTreasuriesOverview,
  findTreasuryDues,
  findTreasuryMonth,
  findTreasurySettings,
  findTreasurySummary,
  updateFund,
  updateTreasuryAccount,
  updateTreasuryCategory,
  updateTreasuryDuesRates,
  updateTreasuryMovementReceipt,
  updateTreasurySettings,
  updateTreasuryTransferInfo,
} from 'src/app/core/api/operations/functions';
import {
  CreateFundRequestDto,
  AcceptPendingExpenseRequestDto,
  PendingExpenseResponseDto,
  CreateTreasuryAccountRequestDto,
  CreateTreasuryCategoryRequestDto,
  CreateTreasuryMovementRequestDto,
  CreateTreasuryTransferRequestDto,
  DuesRateRequestDto,
  FundReportDecision,
  FundListStatus,
  RecordDuesPaymentRequestDto,
  ReportDuesPaymentRequestDto,
  TreasuryFileContentType,
  TreasuryMovementResultResponseDto,
  TreasuryTransferResultResponseDto,
  UpdateFundRequestDto,
  UpdateMovementReceiptRequestDto,
  UpdateTransferInfoRequestDto,
  UpdateTreasuryAccountRequestDto,
  UpdateTreasuryCategoryRequestDto,
  UpdateTreasurySettingsRequestDto,
} from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { FilesService } from 'src/app/core/services/files';
import { FleetApi } from 'src/app/modules/dispatch/data-access/fleet.api';
import { CsvFile } from 'src/app/modules/dispatch/data-access/fleet.models';
import {
  DuesPayment,
  DuesTable,
  Fund,
  FundDetail,
  FundReport,
  MonthState,
  MonthSummary,
  Movement,
  PersonDues,
  Treasury,
  TreasuryAccount,
  TreasuryCategory,
  TreasuryOverviewRow,
  TreasurySettings,
  TreasurySummary,
} from './treasury';

type WithoutId<T> = Omit<T, 'id'> & { id?: string };
const withId = <T extends { id?: string }>(body: T) => ({ ...body, id: body.id ?? crypto.randomUUID() });

/** Tesorería y rendiciones (contrato 51). Cada alta lleva un id del equipo para reintentar sin duplicar. */
@Injectable({ providedIn: 'root' })
export class TreasuryApi {
  readonly #api = inject(OperationsApi);
  readonly #files = inject(FilesService);
  readonly #fleet = inject(FleetApi);

  // ---------- Voluntario ----------
  mine(year?: number): Observable<PersonDues> {
    return this.#api.invoke(findMyDues, year ? { year } : {}, withEtag());
  }

  reportPayment(body: WithoutId<ReportDuesPaymentRequestDto>): Observable<DuesPayment> {
    return this.#api.invoke(createMyDuesPayment, { body: withId(body) }).pipe(map((r) => r.payment));
  }

  withdrawPayment(id: string): Observable<DuesPayment> {
    return this.#api.invoke(createMyDuesPaymentWithdrawal, { id });
  }

  /** Sube el comprobante y devuelve su `fileId`. */
  async upload(file: File): Promise<string> {
    const upload = await firstValueFrom(this.#api.invoke(createTreasuryFileUpload, { body: { contentType: file.type as TreasuryFileContentType, sizeBytes: file.size, name: file.name } }));
    await this.#files.put(upload.uploadUrl, upload.uploadHeaders, file);
    return upload.fileId;
  }

  fileUrl(file: { fileId: string; url: string | null; urlExpiresAt: string | null } | null): Promise<string | null> {
    return file ? this.#files.freshUrl(file.url, file.urlExpiresAt, file.fileId) : Promise.resolve(null);
  }

  // ---------- Tesorerías ----------
  treasuries(): Observable<Treasury[]> {
    return this.#api.invoke(findAllTreasuries, undefined);
  }

  overview(): Observable<TreasuryOverviewRow[]> {
    return this.#api.invoke(findTreasuriesOverview, undefined);
  }

  summary(id: string, month: string): Observable<TreasurySummary> {
    return this.#api.invoke(findTreasurySummary, { id, month }, withEtag());
  }

  accounts(id: string): Observable<TreasuryAccount[]> {
    return this.#api.invoke(findAllTreasuryAccounts, { id });
  }

  createAccount(treasuryId: string, body: WithoutId<CreateTreasuryAccountRequestDto>): Observable<TreasuryAccount> {
    return this.#api.invoke(createTreasuryAccount, { id: treasuryId, body: withId(body) }).pipe(map((r) => r.account));
  }

  updateAccount(id: string, body: UpdateTreasuryAccountRequestDto): Observable<TreasuryAccount> {
    return this.#api.invoke(updateTreasuryAccount, { id, body });
  }

  archiveAccount(id: string, archive: boolean): Observable<TreasuryAccount> {
    return this.#api.invoke(archive ? createTreasuryAccountArchive : createTreasuryAccountRestore, { id });
  }

  saveTransferInfo(id: string, body: UpdateTransferInfoRequestDto): Observable<Treasury> {
    return this.#api.invoke(updateTreasuryTransferInfo, { id, body });
  }

  categories(): Observable<TreasuryCategory[]> {
    return this.#api.invoke(findAllTreasuryCategories, undefined);
  }

  createCategory(body: CreateTreasuryCategoryRequestDto): Observable<TreasuryCategory> {
    return this.#api.invoke(createTreasuryCategory, { body: withId(body) }).pipe(map((r) => r.category));
  }

  updateCategory(id: string, body: UpdateTreasuryCategoryRequestDto): Observable<TreasuryCategory> {
    return this.#api.invoke(updateTreasuryCategory, { id, body });
  }

  archiveCategory(id: string, archive: boolean): Observable<TreasuryCategory> {
    return this.#api.invoke(archive ? createTreasuryCategoryArchive : createTreasuryCategoryRestore, { id });
  }

  // ---------- Movimientos ----------
  movements(id: string, filter: Readonly<{ month?: string; accountId?: string; categoryId?: string; fundId?: string; withoutFile?: boolean; includeVoided?: boolean }>): Observable<Movement[]> {
    const clean = Object.fromEntries(Object.entries(filter).filter(([, v]) => v !== undefined && v !== '' && v !== false));
    return this.#api.invoke(findAllTreasuryMovements, { id, ...clean });
  }

  createMovement(treasuryId: string, body: WithoutId<CreateTreasuryMovementRequestDto>): Observable<TreasuryMovementResultResponseDto> {
    return this.#api.invoke(createTreasuryMovement, { id: treasuryId, body: withId(body) });
  }

  transfer(treasuryId: string, body: WithoutId<CreateTreasuryTransferRequestDto>): Observable<TreasuryTransferResultResponseDto> {
    return this.#api.invoke(createTreasuryTransfer, { id: treasuryId, body: withId(body) });
  }

  voidMovement(id: string, reason: string): Observable<TreasuryMovementResultResponseDto> {
    return this.#api.invoke(createTreasuryMovementVoid, { id, body: { reason } });
  }

  completeReceipt(id: string, body: UpdateMovementReceiptRequestDto): Observable<Movement> {
    return this.#api.invoke(updateTreasuryMovementReceipt, { id, body });
  }

  exportLedger(id: string, from: string, to: string, fallbackName: string): Observable<CsvFile> {
    return this.#fleet.downloadCsv(exportTreasuryLedger.PATH.replace('{id}', encodeURIComponent(id)), new HttpParams().set('from', from).set('to', to), fallbackName);
  }

  // ---------- Cuotas ----------
  dues(id: string, year: number, onlyOwing: boolean): Observable<DuesTable> {
    return this.#api.invoke(findTreasuryDues, { id, year, ...(onlyOwing ? { onlyOwing } : {}) }, withEtag());
  }

  exportDues(id: string, year: number, onlyOwing: boolean, fallbackName: string): Observable<CsvFile> {
    let params = new HttpParams().set('year', String(year));
    if (onlyOwing) params = params.set('onlyOwing', 'true');
    return this.#fleet.downloadCsv(exportTreasuryDues.PATH.replace('{id}', encodeURIComponent(id)), params, fallbackName);
  }

  saveRates(id: string, version: number, fromMonth: string, rates: readonly DuesRateRequestDto[]): Observable<DuesTable> {
    return this.#api.invoke(updateTreasuryDuesRates, { id, body: { version, fromMonth, rates: [...rates] } });
  }

  recordPayment(treasuryId: string, body: WithoutId<RecordDuesPaymentRequestDto>): Observable<DuesPayment> {
    return this.#api.invoke(createTreasuryDuesPayment, { id: treasuryId, body: withId(body) }).pipe(map((r) => r.payment));
  }

  payments(treasuryId: string, status: DuesPayment['status']): Observable<DuesPayment[]> {
    return this.#api.invoke(findAllTreasuryDuesPayments, { id: treasuryId, status });
  }

  confirmPayment(id: string, accountId: string, movementOn?: string | null): Observable<DuesPayment> {
    return this.#api.invoke(createDuesPaymentConfirmation, { id, body: { accountId, ...(movementOn ? { movementOn } : {}) } }).pipe(map((r) => r.payment));
  }

  rejectPayment(id: string, reason: string): Observable<DuesPayment> {
    return this.#api.invoke(createDuesPaymentRejection, { id, body: { reason } });
  }

  voidPayment(id: string, reason: string): Observable<DuesPayment> {
    return this.#api.invoke(createDuesPaymentVoid, { id, body: { reason } });
  }

  exempt(treasuryId: string, firefighterId: string, months: readonly string[], reason: string): Observable<PersonDues> {
    return this.#api.invoke(createTreasuryDuesExemption, { id: treasuryId, body: { firefighterId, months: [...months], reason } });
  }

  removeExemption(treasuryId: string, firefighterId: string, months: readonly string[]): Observable<PersonDues> {
    return this.#api.invoke(createTreasuryDuesExemptionRemoval, { id: treasuryId, body: { firefighterId, months: [...months] } });
  }

  remind(treasuryId: string, firefighterIds?: readonly string[]): Observable<{ sent: number; skipped: number }> {
    return this.#api.invoke(createTreasuryDuesReminder, { id: treasuryId, body: firefighterIds ? { firefighterIds: [...firefighterIds] } : {} });
  }

  ofFirefighter(id: string, year?: number): Observable<PersonDues> {
    return this.#api.invoke(findFirefighterDues, { id, ...(year ? { year } : {}) });
  }

  // ---------- Fondos y rendiciones ----------
  /** Contrato 54: las cargas de combustible con costo pagadas por el cuerpo, para registrarlas como egreso. */
  pendingExpenses(treasuryId: string): Observable<PendingExpenseResponseDto[]> {
    return this.#api.invoke(findAllTreasuryPendingExpenses, { treasuryId, status: 'PENDING' });
  }

  acceptPendingExpense(id: string, body: AcceptPendingExpenseRequestDto): Observable<PendingExpenseResponseDto> {
    return this.#api.invoke(createTreasuryPendingExpenseAcceptance, { id, body });
  }

  dismissPendingExpense(id: string, reason: string): Observable<PendingExpenseResponseDto> {
    return this.#api.invoke(createTreasuryPendingExpenseDismissal, { id, body: { reason } });
  }

  funds(treasuryId: string, status: FundListStatus): Observable<Fund[]> {
    return this.#api.invoke(findAllTreasuryFunds, { id: treasuryId, status });
  }

  createFund(treasuryId: string, body: WithoutId<CreateFundRequestDto>): Observable<FundDetail> {
    return this.#api.invoke(createTreasuryFund, { id: treasuryId, body: withId(body) }).pipe(map((r) => r.fund));
  }

  fund(id: string): Observable<FundDetail> {
    return this.#api.invoke(findFund, { id });
  }

  updateFund(id: string, body: UpdateFundRequestDto): Observable<FundDetail> {
    return this.#api.invoke(updateFund, { id, body });
  }

  closeFund(id: string, close: boolean): Observable<FundDetail> {
    return this.#api.invoke(close ? createFundClose : createFundReopen, { id });
  }

  allocate(fundId: string, movementIds: readonly string[]): Observable<FundDetail> {
    return this.#api.invoke(createFundAllocations, { id: fundId, body: { movementIds: [...movementIds] } });
  }

  unallocate(fundId: string, movementId: string): Observable<FundDetail> {
    return this.#api.invoke(deleteFundAllocation, { id: fundId, movementId });
  }

  createReport(fundId: string, periodFrom: string | null, periodTo: string | null): Observable<FundReport> {
    return this.#api.invoke(createFundReport, { id: fundId, body: { id: crypto.randomUUID(), periodFrom, periodTo } }).pipe(map((r) => r.report));
  }

  report(id: string): Observable<FundReport> {
    return this.#api.invoke(findFundReport, { id });
  }

  refreshReport(id: string, version: number): Observable<FundReport> {
    return this.#api.invoke(createFundReportRefresh, { id, body: { version } });
  }

  submitReport(id: string, version: number, submittedOn: string): Observable<FundReport> {
    return this.#api.invoke(createFundReportSubmission, { id, body: { version, submittedOn } });
  }

  decideReport(id: string, version: number, status: FundReportDecision, decidedOn: string, observation: string | null): Observable<FundReport> {
    return this.#api.invoke(createFundReportDecision, { id, body: { version, status, decidedOn, observation } });
  }

  reopenReport(id: string, version: number, note: string | null): Observable<FundReport> {
    return this.#api.invoke(createFundReportReopen, { id, body: { version, note } });
  }

  voidReport(id: string, version: number, reason: string): Observable<FundReport> {
    return this.#api.invoke(createFundReportVoid, { id, body: { version, reason } });
  }

  /** Pide el ZIP con los comprobantes: queda `GENERATING` y llega `treasury.updated` cuando está listo. */
  attachments(id: string): Observable<FundReport> {
    return this.#api.invoke(createFundReportAttachments, { id });
  }

  exportReport(id: string, fallbackName: string): Observable<CsvFile> {
    return this.#fleet.downloadCsv(exportFundReport.PATH.replace('{id}', encodeURIComponent(id)), new HttpParams(), fallbackName);
  }

  // ---------- Cierre de mes ----------
  months(treasuryId: string, year: number): Observable<MonthState[]> {
    return this.#api.invoke(findAllTreasuryMonths, { id: treasuryId, year });
  }

  month(treasuryId: string, month: string): Observable<MonthSummary> {
    return this.#api.invoke(findTreasuryMonth, { id: treasuryId, month });
  }

  closeMonth(treasuryId: string, month: string): Observable<MonthState> {
    return this.#api.invoke(createTreasuryMonthClose, { id: treasuryId, month });
  }

  reopenMonth(treasuryId: string, month: string, reason: string): Observable<MonthState> {
    return this.#api.invoke(createTreasuryMonthReopen, { id: treasuryId, month, body: { reason } });
  }

  // ---------- Ajustes ----------
  settings(): Observable<TreasurySettings> {
    return this.#api.invoke(findTreasurySettings, undefined);
  }

  saveSettings(body: UpdateTreasurySettingsRequestDto): Observable<TreasurySettings> {
    return this.#api.invoke(updateTreasurySettings, { body });
  }
}
