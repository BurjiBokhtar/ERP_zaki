/* ═══════════════════════════════════════════════════════
   Burji Bokhtar — i18n (TJ / RU / EN)
   Ҳамаи матнҳои асосии UI дар ин ҷо
═══════════════════════════════════════════════════════ */

export type Lang = "tj" | "ru" | "en";

export const TRANSLATIONS: Record<string, Record<Lang, string>> = {
  /* ── Navigation ── */
  nav_omor:        { tj:"Омор",              ru:"Аналитика",    en:"Analytics"       },
  nav_crm:         { tj:"Фурӯши хонаҳо",    ru:"Продажи",      en:"Sales"           },
  nav_prod:        { tj:"Истеҳсолот",        ru:"Производство", en:"Production"      },
  nav_anbor:       { tj:"Анбор",             ru:"Склад",        en:"Warehouse"       },
  nav_finance:     { tj:"Молия",             ru:"Финансы",      en:"Finance"         },
  nav_tasks:       { tj:"Вазифаҳо",          ru:"Задачи",       en:"Tasks"           },
  nav_sms:         { tj:"SMS",               ru:"SMS",          en:"SMS"             },
  nav_log:         { tj:"Журнал",            ru:"Журнал",       en:"Activity Log"    },

  /* ── Hero / Omor ── */
  hero_company:    { tj:"ҶДММ «Бурҷи Бохтар»",ru:"ООО «Бурчи Бохтар»",en:"LLC «Burji Bokhtar»" },
  hero_live:       { tj:"Дар вақти воқеӣ",   ru:"В реальном времени", en:"Real-time"   },
  hero_balance:    { tj:"Тавозуни умумӣ",     ru:"Общий баланс",        en:"Total Balance" },
  hero_sales:      { tj:"Фурӯши хонаҳо",     ru:"Продажи квартир",     en:"Apartment Sales" },
  hero_sold:       { tj:"Хонаҳои фурӯхта",   ru:"Продано квартир",     en:"Sold Apartments" },
  hero_projects:   { tj:"Лоиҳаҳо",           ru:"Проекты",             en:"Projects"   },
  hero_rate:       { tj:"Курси USD",          ru:"Курс USD",            en:"USD Rate"   },

  /* ── Section tags ── */
  sec_sales:       { tj:"Фурӯши хонаҳо",     ru:"Продажи квартир",     en:"Apartment Sales" },
  sec_finance:     { tj:"Молия",              ru:"Финансы",             en:"Finance"    },
  sec_prod:        { tj:"Истеҳсолот",         ru:"Производство",        en:"Production" },
  sec_anbor:       { tj:"Анбор",              ru:"Склад",               en:"Warehouse"  },
  sec_tasks:       { tj:"Вазифаҳо",           ru:"Задачи",              en:"Tasks"      },
  sec_alerts:      { tj:"Огоҳиҳо ва Журнал", ru:"Уведомления и журнал",en:"Alerts & Log"},
  sec_modules:     { tj:"Системаи ERP",       ru:"Система ERP",         en:"ERP System" },

  /* ── Section titles ── */
  title_sales:     { tj:"Фурӯш ва пардохтҳо",        ru:"Продажи и платежи",        en:"Sales & Payments"      },
  title_finance:   { tj:"Даромад ва харҷи молиявӣ",   ru:"Доходы и расходы",         en:"Income & Expenses"     },
  title_prod:      { tj:"Дархостҳои истеҳсолот",      ru:"Производственные заявки",  en:"Production Orders"     },
  title_anbor:     { tj:"Захираи молҳо",              ru:"Складские запасы",         en:"Stock Inventory"       },
  title_tasks:     { tj:"Вазъи иҷрои вазифаҳо",      ru:"Статус выполнения задач",  en:"Task Execution Status" },
  title_alerts:    { tj:"Хабарҳои муҳим ва амалиётҳо",ru:"Важные уведомления",       en:"Important Alerts"      },
  title_modules:   { tj:"Ҳамаи модулҳо",             ru:"Все модули",               en:"All Modules"           },

  /* ── Sub descriptions ── */
  sub_sales:       { tj:"Омори пардохтҳо, лоиҳаҳо ва ҳолати хонаҳо", ru:"Статистика платежей, проектов и квартир", en:"Payment stats, projects and apartments" },
  sub_finance:     { tj:"Умумии молиявии 6 моҳ бо тафкик аз рӯи асъор",  ru:"Финансовые итоги за 6 месяцев по валютам", en:"6-month financial summary by currency"   },
  sub_prod:        { tj:"Вазъи дархостҳо, ҳаҷм ва таҳвили маҳсулот",     ru:"Статус заявок, объём и отгрузка",          en:"Order status, volume and shipment"       },
  sub_anbor:       { tj:"Вазъи захира, камбуд ва молҳои критикӣ",        ru:"Состояние запасов, нехватка и критические", en:"Stock status, shortages and critical items"},
  sub_tasks:       { tj:"Умумии вазифаҳо, таъхир ва иҷрои онҳо",         ru:"Общие задачи, просрочки и исполнение",     en:"Total tasks, overdue and execution"      },
  sub_alerts:      { tj:"Огоҳиҳои системавӣ ва журнали амалиётҳо",       ru:"Системные уведомления и журнал операций",  en:"System alerts and activity log"         },
  sub_modules:     { tj:"Ба ҳар модул клик кунед",                       ru:"Нажмите на модуль для перехода",           en:"Click on a module to navigate"           },

  /* ── Stats ── */
  paid_tjs:        { tj:"Пардохта · TJS",       ru:"Оплачено · TJS",      en:"Paid · TJS"          },
  partial:         { tj:"Қарздорӣ",             ru:"Задолженность",        en:"Debt"                },
  potential:       { tj:"Потенсиал",             ru:"Потенциал",            en:"Potential"           },
  apt_status:      { tj:"Ҳолати хонаҳо",        ru:"Статус квартир",       en:"Apartment Status"    },
  sold_label:      { tj:"фурӯхта",               ru:"продано",             en:"sold"                },
  res_label:       { tj:"брон",                  ru:"забронировано",        en:"reserved"            },
  free_label:      { tj:"холӣ",                  ru:"свободно",             en:"available"           },
  income_tjs:      { tj:"Умумий даромад · TJS",  ru:"Общий доход · TJS",   en:"Total Income · TJS"  },
  expense_tjs:     { tj:"Умумий харҷ · TJS",     ru:"Общие расходы · TJS", en:"Total Expense · TJS" },
  profit_tjs:      { tj:"Фоида · TJS",           ru:"Прибыль · TJS",       en:"Profit · TJS"        },
  income_usd:      { tj:"Умумий даромад · USD",  ru:"Общий доход · USD",   en:"Total Income · USD"  },
  expense_usd:     { tj:"Умумий харҷ · USD",     ru:"Общие расходы · USD", en:"Total Expense · USD" },
  profit_usd:      { tj:"Фоида · USD",           ru:"Прибыль · USD",       en:"Profit · USD"        },
  orders:          { tj:"Дархостҳо",             ru:"Заявки",              en:"Orders"              },
  produced:        { tj:"Истеҳсол",              ru:"Произведено",          en:"Produced"            },
  shipped:         { tj:"Фиристода",             ru:"Отгружено",            en:"Shipped"             },
  positions:       { tj:"Позицияҳо",             ru:"Позиций",             en:"Positions"           },
  low_stock:       { tj:"Захираи кам",           ru:"Мало на складе",      en:"Low Stock"           },
  critical:        { tj:"Критикӣ",               ru:"Критические",         en:"Critical"            },
  tasks_total:     { tj:"Умумӣ",                 ru:"Всего",               en:"Total"               },
  tasks_overdue:   { tj:"Таъхир",                ru:"Просрочено",          en:"Overdue"             },
  tasks_progress:  { tj:"Дар иҷро",              ru:"В работе",            en:"In Progress"         },
  tasks_done:      { tj:"Тамом",                 ru:"Выполнено",           en:"Done"                },
  all_tasks:       { tj:"Ҳамаи вазифаҳо",        ru:"Все задачи",          en:"All Tasks"           },

  /* ── Chart labels ── */
  ch_apt_status:   { tj:"Ҳолати хонаҳо",         ru:"Статус квартир",      en:"Apt. Status"         },
  ch_monthly_pay:  { tj:"Пардохти моҳона · TJS",  ru:"Ежемесячные платежи",en:"Monthly Payments"    },
  ch_proj_prog:    { tj:"Прогресси лоиҳаҳо",      ru:"Прогресс проектов",  en:"Project Progress"    },
  ch_income_exp:   { tj:"Даромад vs Харҷ · TJS",  ru:"Доходы vs Расходы",  en:"Income vs Expense"   },
  ch_last_orders:  { tj:"Охирин дархостҳо · м³",  ru:"Последние заявки",   en:"Latest Orders · m³"  },
  ch_critical:     { tj:"Молҳои критикӣ",          ru:"Критические позиции",en:"Critical Items"      },
  ch_alerts:       { tj:"Огоҳиҳо",                 ru:"Уведомления",        en:"Alerts"              },
  ch_log:          { tj:"Охирин амалиётҳо",        ru:"Последние операции", en:"Recent Activity"     },
  ch_all_ok:       { tj:"Ҳама хуб аст",            ru:"Всё в порядке",      en:"All good"            },
  log_all:         { tj:"Ҳама →",                  ru:"Все →",              en:"All →"               },
  all_modules:     { tj:"Ҳамаи модулҳо",           ru:"Все модули",         en:"All Modules"         },

  /* ── Alerts ── */
  alert_partial:   { tj:"Қарздорӣ:",             ru:"Задолженность:",      en:"Debt:"               },
  alert_overdue:   { tj:"Таъхир:",               ru:"Просрочено:",         en:"Overdue:"            },
  alert_ready:     { tj:"дархост тайёр",          ru:"заявок готово",       en:"orders ready"        },

  /* ── Warehouse ── */
  wh_total_val:    { tj:"Умумии арзиш",           ru:"Общая стоимость",     en:"Total Value"         },
  wh_types:        { tj:"Намудҳои мол",            ru:"Наименований",        en:"Item Types"          },
  wh_add:          { tj:"Моли нав",               ru:"Добавить товар",      en:"New Item"            },

  /* ── Common ── */
  btn_open:        { tj:"Кушодан →",             ru:"Открыть →",           en:"Open →"              },
  btn_all:         { tj:"Ҳамаи",                 ru:"Все",                 en:"All"                 },
  ok_all:          { tj:"Ҳама хуб",              ru:"Всё хорошо",          en:"All good"            },
  log_empty:       { tj:"Журнал холӣ",            ru:"Журнал пуст",         en:"Log is empty"        },
  rate_label:      { tj:"Курси USD",              ru:"Курс USD",            en:"USD Rate"            },
  usd_equiv:       { tj:"Муодили USD",            ru:"Эквивалент USD",      en:"USD equivalent"      },

  /* ── Common buttons / actions (used across all pages) ── */
  btn_cancel:      { tj:"Бекор",                  ru:"Отмена",              en:"Cancel"              },
  btn_save:        { tj:"Сабт кардан",            ru:"Сохранить",           en:"Save"                },
  btn_add:         { tj:"Илова кардан",           ru:"Добавить",            en:"Add"                 },
  btn_delete:      { tj:"Ҳазф кардан",            ru:"Удалить",             en:"Delete"              },
  btn_edit:        { tj:"Таҳрир",                 ru:"Редактировать",       en:"Edit"                },
  btn_print:       { tj:"Чоп",                    ru:"Печать",              en:"Print"               },
  btn_export_excel:{ tj:"Excel",                  ru:"Excel",               en:"Excel"               },
  btn_export_pdf:  { tj:"PDF",                    ru:"PDF",                 en:"PDF"                 },
  btn_search:      { tj:"Ҷустуҷӯ",                ru:"Поиск",               en:"Search"              },
  btn_filter:      { tj:"Филтр",                  ru:"Фильтр",              en:"Filter"              },
  btn_close:       { tj:"Пӯшидан",                ru:"Закрыть",             en:"Close"               },
  btn_open:        { tj:"Кушодан",                ru:"Открыть",             en:"Open"                },
  btn_view_all:    { tj:"Ҳамаро дидан",           ru:"Смотреть все",        en:"View all"            },
  btn_new_op:      { tj:"Амалиёти нав",           ru:"Новая операция",      en:"New operation"       },
  not_found:       { tj:"Ҳеҷ чиз ёфт нашуд",      ru:"Ничего не найдено",   en:"Nothing found"       },
  empty_list:      { tj:"Рӯйхат холӣ аст",        ru:"Список пуст",         en:"List is empty"       },
  total_label:     { tj:"Ҷамъ",                   ru:"Итого",               en:"Total"               },
  balance_label:   { tj:"Боқимонда",              ru:"Остаток",             en:"Balance"             },
  loading_label:   { tj:"Боргузорӣ...",           ru:"Загрузка...",         en:"Loading..."          },

  /* ── Apartment / order statuses (shared CRM/Production/Omor) ── */
  status_sold:     { tj:"Фурӯхта шуд",            ru:"Продано",             en:"Sold"                },
  status_reserved: { tj:"Брон шудааст",           ru:"Забронировано",       en:"Reserved"            },
  status_free:     { tj:"Холӣ",                   ru:"Свободно",            en:"Available"           },
  status_progress: { tj:"Дар иҷро",               ru:"В работе",            en:"In progress"         },
  status_done:     { tj:"Иҷро шуд",               ru:"Выполнено",           en:"Done"                },
  status_overdue:  { tj:"Гузаштааст",             ru:"Просрочено",          en:"Overdue"             },
  status_pending:  { tj:"Дар интизорӣ",           ru:"В ожидании",          en:"Pending"             },
  status_active:   { tj:"Фаъол",                  ru:"Активный",            en:"Active"              },
  status_inactive: { tj:"Ғайрифаъол",             ru:"Неактивный",          en:"Inactive"            },

  /* ── Finance: tab names ── */
  fin_tab_ledger:    { tj:"Дафтар",        ru:"Журнал",        en:"Ledger"        },
  fin_tab_cashflow:  { tj:"Ҷараёни пул",   ru:"Движение денег", en:"Cash Flow"     },
  fin_tab_debts:     { tj:"Қарзҳо",        ru:"Долги",         en:"Debts"         },
  fin_tab_agents:    { tj:"Таъминотчиён",  ru:"Поставщики",    en:"Suppliers"     },
  fin_tab_salary:    { tj:"Маош",          ru:"Зарплата",      en:"Salary"        },
  fin_tab_invoices:  { tj:"Счётҳо",        ru:"Счета",         en:"Invoices"      },
  fin_tab_taxes:     { tj:"Андозҳо",       ru:"Налоги",        en:"Taxes"         },
  fin_tab_settings:  { tj:"Танзимот",      ru:"Настройки",     en:"Settings"      },
  fin_period_today:  { tj:"Имрӯз",         ru:"Сегодня",       en:"Today"         },
  fin_period_month:  { tj:"Моҳ",           ru:"Месяц",         en:"Month"         },
  fin_period_year:   { tj:"Сол",           ru:"Год",           en:"Year"          },
  fin_period_all:    { tj:"Ҳама вақт",     ru:"Всё время",     en:"All time"      },
  fin_debtors:       { tj:"Дебиторка",     ru:"Дебиторка",     en:"Receivables"   },
  fin_creditors:     { tj:"Кредиторка",    ru:"Кредиторка",    en:"Payables"      },
  fin_owed_to_us:    { tj:"Ба мо қарздоранд", ru:"Нам должны", en:"Owed to us"    },
  fin_we_owe:        { tj:"Мо қарздорем",  ru:"Мы должны",     en:"We owe"        },
  fin_cash_balance:  { tj:"Балансии касса", ru:"Баланс кассы", en:"Cash balance"  },
  fin_income:        { tj:"Даромад",       ru:"Доходы",        en:"Income"        },
  fin_expense:       { tj:"Харҷ",          ru:"Расходы",       en:"Expense"       },
  net_label:         { tj:"Нетто",          ru:"Нетто",         en:"Net"           },

  /* ── Page titles ── */
  page_title_finance:    { tj:"Молия",          ru:"Финансы",       en:"Finance"     },
  page_title_crm:        { tj:"Фурӯши хонаҳо",  ru:"Продажи квартир", en:"Apartment Sales" },
  page_title_production: { tj:"Истеҳсолот",     ru:"Производство",  en:"Production"  },
  page_title_warehouse:  { tj:"Анбор",          ru:"Склад",         en:"Warehouse"   },
  page_title_sms:        { tj:"СМС",            ru:"СМС",           en:"SMS"         },
  page_title_tasks:      { tj:"Вазифаҳо",       ru:"Задачи",        en:"Tasks"       },
  page_title_users:      { tj:"Корбарон",       ru:"Пользователи",  en:"Users"       },
  page_title_log:        { tj:"Журнали амалиёт", ru:"Журнал действий", en:"Activity log" },

  /* ── CRM: tab names ── */
  crm_tab_chess:     { tj:"Шахматка",      ru:"Шахматка",      en:"Chess board"   },
  crm_tab_clients:   { tj:"Мизоҷон",       ru:"Клиенты",       en:"Clients"       },
  crm_tab_setup:     { tj:"Созиш",         ru:"Настройки",     en:"Setup"         },

  /* ── Production: tab names ── */
  prod_tab_orders:    { tj:"Дархостҳо",     ru:"Заказы",        en:"Orders"        },
  prod_tab_materials: { tj:"Ашёи хом",      ru:"Сырьё",         en:"Materials"     },
  prod_tab_new:       { tj:"Дархости нав",  ru:"Новый заказ",   en:"New order"     },

  /* ── Warehouse: tab names ── */
  wh_tab_stock:      { tj:"Захира",        ru:"Склад",         en:"Stock"         },
  wh_tab_history:    { tj:"Таърих",        ru:"История",       en:"History"       },
  wh_tab_suppliers:  { tj:"Таъминкорон",   ru:"Поставщики",    en:"Suppliers"     },

  /* ── SMS: tab names ── */
  sms_tab_queue:      { tj:"Навбат",        ru:"Очередь",       en:"Queue"         },
  sms_tab_history:    { tj:"Таърих",        ru:"История",       en:"History"       },
  sms_tab_templates:  { tj:"Шаблонҳо",      ru:"Шаблоны",       en:"Templates"     },
  sms_tab_settings:   { tj:"Танзимот",      ru:"Настройки",     en:"Settings"      },

  /* ── Users: tab names ── */
  users_tab_users:    { tj:"Корбарон",      ru:"Пользователи",  en:"Users"         },
  users_tab_settings: { tj:"Танзимот",      ru:"Настройки",     en:"Settings"      },

  /* ── Tasks: filters ── */
  tasks_filter_all:      { tj:"Ҳама",       ru:"Все",           en:"All"           },
  tasks_filter_todo:     { tj:"Нашуд",      ru:"Не сделано",    en:"To do"         },
  tasks_filter_progress: { tj:"Дар иҷро",   ru:"В процессе",    en:"In progress"   },
  tasks_filter_done:     { tj:"Шуд",        ru:"Сделано",       en:"Done"          },
};

/** Get translation for a key in the current language */
export function t(key: string, lang: Lang): string {
  return TRANSLATIONS[key]?.[lang] ?? TRANSLATIONS[key]?.["tj"] ?? key;
}

/** All available languages */
export const LANGS: { code: Lang; label: string; flag: string }[] = [
  { code: "tj", label: "ТЈ", flag: "🇹🇯" },
  { code: "ru", label: "РУ", flag: "🇷🇺" },
  { code: "en", label: "EN", flag: "🇬🇧" },
];
