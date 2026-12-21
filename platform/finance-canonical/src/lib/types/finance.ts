export type Movement = {
    id: string;
    /** Concorrência otimista (Fase 7) — presente em leituras persistidas. */
    revision?: number;
    amount: number;
    description?: string;
    category?: string;
    subcategory?: string;
    installmentCount?: number;
    date?: string | { seconds?: number };
    isPaid?: boolean;
    accountId?: string;
    isFixed?: boolean | string | number;
    recurrenceGroupId?: string | null;
    /** Mês civil da projeção (YYYY-MM-DD). Trocar o cartão vale a partir daqui, sem reescrever a cobrança anterior. */
    seriesAccountFrom?: string | null;
    referenceOnly?: boolean;
    cashOutConfirmedPeriods?: string | string[] | null;
    /** Mapa JSON vencimento → dia civil em que debitou no caixa (pagamento antecipado). */
    cashOutPaidOn?: string | Record<string, string> | null;
    isCofrinho?: boolean;
    splitRequestId?: string | null;
    tripId?: string | null;
    tripExpenseId?: string | null;
    paidFromCofrinho?: boolean;
    paid_from_cofrinho?: boolean;
    source?: string | null;
    externalRef?: string | null;
    external_ref?: string | null;
};

export type Account = {
    id: string;
    name: string;
    userId?: string;
    holderUserId?: string | null;
    holderUserName?: string | null;
    holderName?: string | null;
    type?: string;
    balance?: number;
    initialBalance?: number;
    limit?: number;
    dueDay?: number;
    dueDate?: number;
    closeDay?: number;
    closingDay?: number;
    linkedAccountId?: string;
    plasticColor?: string;
    plasticTone?: string;
    /** Papéis na carteira (corrente, crédito, VA…). Vazio = inferir do `type`. */
    walletFunctions?: string[];
    /** Saldo exibido no dashboard/carteira vem desta conta quando true. */
    isPrimaryCash?: boolean;
    /** Conta espelhada via Pluggy (Open Finance); sync só para o titular. */
    pluggyItemId?: string | null;
    pluggyAccountId?: string | null;
};

export type SplitUserRef = {
    id?: string;
    name?: string | null;
    email?: string | null;
};

export type SplitSourceExpense = {
    id?: string;
    description?: string;
    amount?: number;
    date?: string | { seconds?: number };
    category?: string;
    subcategory?: string;
    isCofrinho?: boolean;
    isFixed?: boolean;
    installmentCount?: number;
    recurrenceGroupId?: string | null;
};

export type ExpenseSplitRequest = {
    id: string;
    sourceExpenseId?: string;
    amount?: number;
    status?: string;
    splitScope?: string;
    targetInstallmentIndex?: number | null;
    targetPeriodKey?: string | null;
    sourceInstallmentCount?: number | null;
    requesterCreditAccountId?: string | null;
    requester?: SplitUserRef;
    recipient?: SplitUserRef;
    sourceExpense?: SplitSourceExpense | null;
    createdAt?: string;
};

export type SplitBundle = {
    incoming: ExpenseSplitRequest[];
    outgoing: ExpenseSplitRequest[];
};

/** Pré-preenchimento do modal de saída ao aceitar um rateio. */
export type ExpenseSplitSeed = {
    splitRequestId: string;
    splitAmount: number;
    splitScope?: string;
    sourceExpense?: SplitSourceExpense | null;
    sourceInstallmentCount?: number;
};

export type TravelDocument = {
    cpf?: string;
    passportNumber?: string;
    passportExpiresOn?: string;
    birthDate?: string;
};

export type HouseholdMemberRow = {
    id: string;
    name?: string;
    email?: string;
    role?: string;
    travelDocument?: TravelDocument;
};

export type UserProfile = {
    id?: string;
    email?: string;
    currency?: string;
    name?: string;
    profilePhotoURL?: string;
    financePreferences?: Record<string, unknown>;
};

export type CofrinhoTripPayloadOutflow = {
    tripId: string;
    tripTitle?: string;
    tripExpenseId: string;
    financeExpenseId?: string;
    amount: number;
    description: string;
    spentOn?: string;
    accountId?: string;
};

export type LifeTaskCategoryRow = {
    id: string;
    slug: string;
    label: string;
    color: string;
    sortOrder: number;
};

export type LifeTaskRow = {
    id: string;
    title: string;
    categoryId?: string | null;
    categoryLabel?: string | null;
    categoryColor?: string | null;
    lifeCategory?: string;
    status?: string;
    priority?: string;
    description?: string;
    subtasks?: { id: string; title: string; done: boolean }[];
    startDate?: string | null;
    dueDate?: string | null;
    dueTimeStart?: string | null;
    dueTimeEnd?: string | null;
    pinned?: boolean;
    projectId?: string | null;
    projectBoardStatus?: string | null;
};

export type LifeProjectMemberRow = {
    id: string;
    userId: string;
    role: string;
    name?: string | null;
    email?: string | null;
    profilePhotoURL?: string | null;
};

export type LifeProjectRow = {
    id: string;
    userId: string;
    title: string;
    description?: string | null;
    priority?: string;
    accentColor?: string;
    startDate?: string | null;
    dueDate?: string | null;
    tags?: string[];
    archived?: boolean;
    taskCount?: number;
    taskCountsByColumn?: Record<string, number>;
    members?: LifeProjectMemberRow[];
};

export type LifeGoalRow = {
    id: string;
    name: string;
    targetAmount: number;
    currentAmount: number;
    goalType?: string;
    linkedAccountIds: string[];
    lifeCategory?: string;
    quadrant?: string;
    progressPercent?: number;
    status?: string;
    goalYear?: number;
    description?: string;
    obstacles?: string[];
    tasks?: { id: string; title: string; done: boolean }[];
    targetDeadline?: string | null;
    quarter?: string;
    goalKind?: string;
    goalIcon?: string;
};

export type FinanceData = {
    userProfile: UserProfile | null;
    userAccounts: Account[];
    userExpenses: Movement[];
    userGains: Movement[];
    cofrinhoBuckets: unknown[];
    cofrinhoApplications: unknown[];
    cofrinhoBucketGoals: unknown[];
    cofrinhoMonthlyBalances?: unknown[];
    /** Gastos “Debitar da meta” ainda só no payload da viagem. */
    cofrinhoTripPayloadOutflows?: CofrinhoTripPayloadOutflow[];
    userDebts: unknown[];
    userDebtUpdates: unknown[];
    expenseSplitRequests: SplitBundle;
    userNotifications: unknown[];
    household: unknown;
    householdMembers: HouseholdMemberRow[];
    userGoals: LifeGoalRow[];
    userLifeTasks: LifeTaskRow[];
    userLifeTaskCategories: LifeTaskCategoryRow[];
    userLifeProjects: LifeProjectRow[];
    userLifeProjectTags?: string[];
};

export type DashboardFlow = 'gains' | 'expenses';

export type DashboardFacets = {
    gains: Set<'paid' | 'unpaid'>;
    expenses: Set<'paid' | 'unpaid' | 'fixed' | 'recurring' | 'credit' | 'pix'>;
};