<!--
  A composed view of the archive, generated at build time.
  This is not a document of the corpus: it has no identifier and no series.
  What it states is read from: system/SYS-008-the-account.md, system/SYS-012-suppliers.md, operations/OPS-017-the-enisa-loan.md, web/src/data/ledger-2026.csv, web/src/data/sales.csv, web/src/data/tax.ts, web/src/data/money.ts, web/src/data/payroll.csv, standards/STD-036-one-account.md, debt/DBT-022-legal-debts-and-questions-for-counsel.md
  Cite those, never this file.
-->

> Generated from `system/SYS-008-the-account.md`, `system/SYS-012-suppliers.md`, `operations/OPS-017-the-enisa-loan.md`, `web/src/data/ledger-2026.csv`, `web/src/data/sales.csv`, `web/src/data/tax.ts`, `web/src/data/money.ts`, `web/src/data/payroll.csv`, `standards/STD-036-one-account.md`, `debt/DBT-022-legal-debts-and-questions-for-counsel.md`. Cite the source documents, not this view.
# The books of Numen Games S.L.

Since 2024-02-16, the day the company was incorporated (Numinia was conceived on 2020-11-02). Real figures: the FY2025 received-invoices book, the Q3 2026 invoices, payroll at employer cost, the Mercantile Registry and ENISA's public loan search. The 2024 invoice book and January–June 2026 invoices are not loaded yet.

## The company

|  |  |
|---|---|
| Name | Numen Games S.L. |
| Tax ID | B70735949 |
| Office | Calle Chile 10, 28290 Las Rozas de Madrid |
| Incorporated | 2024-02-16 |
| Share capital | €5,512.40 |
| Registry | Madrid · T 46518 · F 130 · H M-816810 |
| Activity | CNAE 6201 · computer programming |
| Governed by | A sole director: Christian-Rodolfo Märtens |
| Emerging company | since 2025-05-06, 5 years (Law 28/2022) |
| Contact | legal@numengames.com |

## What it spent in FY2025

Net of VAT, payroll included at employer cost: **€181,475**. Companies one line per invoice; people who invoice one line a month as a group, payroll one line a quarter for all staff, so nobody's pay can be read.

| What | FY2025 | Share |
|---|---|---|
| People | €68,902 | 38.0% |
| Payroll | €60,435 | 33.3% |
| Legal counsel | €23,540 | 13.0% |
| Events and travel | €5,740 | 3.2% |
| Loan interest | €5,667 | 3.1% |
| External studios | €5,516 | 3.0% |
| Cloud and servers | €5,158 | 2.8% |
| Artificial intelligence | €2,157 | 1.2% |
| Hardware | €1,941 | 1.1% |
| Software and licences | €1,713 | 0.9% |
| Gestoría, registry, associations | €707 | 0.4% |
| **Total** | **€181,475** | — |

| Quarter | Net |
|---|---|
| Q1 2025 | €44,699 |
| Q2 2025 | €37,154 |
| Q3 2025 | €56,201 |
| Q4 2025 | €43,421 |

The ledger itself: [/system/open-books.csv](/system/open-books.csv).

## July–September 2026

Net of VAT, payroll included: **€15,773**, about €5,258 a month. People who invoice and payroll each one line a quarter, since there are fewer than three.

## Income

| Date | Invoice | Sector | Base | Original |
|---|---|---|---|---|
| 2024-07-31 | 2024-1 | Training | €200.00 | — |
| 2024-11-30 | 2024-2 | Training | €1,600.00 | — |
| 2025-01-31 | US-2025-01 | Public sector · United States | €3,361.25 | 3493.33 USD |
| 2025-02-28 | US-2025-02 | Public sector · United States | €3,355.41 | 3493.33 USD |
| 2025-03-31 | US-2025-03 | Public sector · United States | €3,230.07 | 3493.33 USD |
| 2025-04-30 | US-2025-04 | Public sector · United States | €3,071.62 | 3493.33 USD |
| 2025-05-31 | US-2025-05 | Public sector · United States | €3,080.80 | 3493.33 USD |
| 2025-06-30 | US-2025-06 | Public sector · United States | €2,980.65 | 3493.33 USD |

Each client by sector until it agrees to be named. Dollars converted at the European Central Bank's rate of each invoice's date.

## Taxes

Every tax figure is an estimate computed from the lines until the gestoría's filed returns are loaded. Not tax advice.

- **VAT** (IVA; 303 every quarter · 390 the yearly summary). A 21% tax on almost everything sold. Companies are only its collectors: they add it to what they sell, subtract what they paid on what they bought, and settle the difference with Hacienda. *For us:* We buy a lot and sold little with VAT: our one big client is abroad, and services sold outside the EU carry no Spanish VAT. So Hacienda owes us VAT, quarter after quarter.
- **Withholding** (Retenciones de IRPF; 111 every quarter · 190 the yearly summary). When the company pays a salary or a professional's invoice, it keeps back part of it (the professionals' 15%, a share of each payslip) and pays it to Hacienda in their name, as an advance on their own income tax. *For us:* Every quarter: the income tax kept from the payroll and from professionals' invoices.
- **Social security** (Seguridad Social; a monthly payment (RED system)). Contributions that pay for pensions, sick leave and unemployment. Part is taken from the employee's payslip, the larger part is paid by the company on top of the salary. *For us:* Paid each month for the staff on payroll; it is most of the difference between a salary and what it costs.
- **Corporate tax** (Impuesto sobre Sociedades; 200 once a year, in July). The company's own income tax: a share of its profit. With losses there is nothing to pay, and the losses are kept to lower the tax of future profitable years. *For us:* Nothing to pay so far: the company has had losses every year. As an emerging company its rate will be 15% instead of 25% for its first four profitable years.
- **Information returns** (Declaraciones informativas; 347 (anyone over 3,005.06 € a year) · 349 (EU suppliers and clients)). Lists that cost nothing but must be filed: who the company bought from and sold to, so Hacienda can cross them with the other side's returns. *For us:* Our main suppliers and our client enter the 347; the EU suppliers that invoice without VAT enter the 349.

A VAT quarter ends in one of three ways:

- **To pay.** We charged our clients more VAT than our suppliers charged us. The difference is not ours: we hand it to Hacienda.
- **To offset.** Our suppliers charged us more VAT than we charged. Hacienda owes us the difference; it waits as a credit and is subtracted from the next quarters' VAT, for up to four years.
- **To refund.** Only possible in the fourth quarter: instead of waiting, we ask Hacienda to pay the whole credit into the bank. It has six months; after that it owes interest.

| By | What | Form | Estimate |
|---|---|---|---|
| 2026-10-20 | VAT, Q3 2026 | 303 | to offset · 0 € to pay |
| 2026-10-20 | Withholding, Q3 2026 | 111 | ≈ 1,331 € to pay |
| 2026-10-30 | Social security, September | RED | ≈ 606 € |
| 2026-11-30 | Social security, October | RED | ≈ 606 € |
| 2026-12-31 | Social security, November | RED | ≈ 606 € |
| 2027-01-20 | Withholding, Q4 2026 | 111 | ≈ 1,327 € to pay |
| 2027-02-01 | VAT, Q4 2026: offset or ask for the refund | 303 + 390 | the year's credit |
| 2027-02-01 | Withholding, yearly summary | 190 | information |
| 2027-03-01 | Suppliers and clients over 3,005.06 € | 347 | information |
| 2027-04-20 | VAT and withholding, Q1 2027 | 303 + 111 | as Q4 |
| 2027-04-30 | Legalise the 2026 company books | Registry | ≈ 50 € |
| 2027-07-26 | Corporate tax, FY2026 | 200 | 0 €: a loss |
| 2027-07-30 | File the FY2026 annual accounts | Registry | ≈ 70 € |

## How the capital grew

| Date | Step | Increase | Capital after | Source |
|---|---|---|---|---|
| 2024-02-16 | Share capital at incorporation | €3,000.00 | €3,000.00 | [BORME-A-2024-55-28](https://www.boe.es/diario_borme/txt.php?id=BORME-A-2024-55-28) |
| 2024-04-25 | First increase | €262.40 | €3,262.40 | [BORME-A-2024-86-28](https://www.boe.es/diario_borme/txt.php?id=BORME-A-2024-86-28) |
| 2024-04-25 | Second increase, the same day | €1,050.00 | €4,312.40 | [BORME-A-2024-86-28](https://www.boe.es/diario_borme/txt.php?id=BORME-A-2024-86-28) |
| 2026-01-28 | Third increase | €1,200.00 | €5,512.40 | [BORME-A-2026-23-28](https://www.boe.es/diario_borme/txt.php?id=BORME-A-2026-23-28) |

Who holds which part is not in the Registry and is not published here until the partners agree.

## Every registered act

- **2024-02-16** — Incorporated. Share capital 3,000.00 €. Sole director: Clio Beruete Concostrina. Seat: Calle Chile 10, Las Rozas de Madrid. ([BORME-A-2024-55-28](https://www.boe.es/diario_borme/txt.php?id=BORME-A-2024-55-28))
- **2024-04-25** — Two capital increases. +262.40 € and +1,050.00 €, to 4,312.40 €. ([BORME-A-2024-86-28](https://www.boe.es/diario_borme/txt.php?id=BORME-A-2024-86-28))
- **2024-05-14** — Attorney-in-fact appointed. Pablo Fernández-Maquieira Martínez. ([BORME-A-2024-97-28](https://www.boe.es/diario_borme/txt.php?id=BORME-A-2024-97-28))
- **2024-10-22** — ENISA participative loan. 100,000 € granted. ([ENISA](https://www.enisa.es/sobre-enisa/consuta-datos-publicos/))
- **2025-05-06** — Emerging company. Recognised under Law 28/2022, with five years of its benefits. ([BORME-A-2025-149-28](https://www.boe.es/diario_borme/txt.php?id=BORME-A-2025-149-28))
- **2026-01-28** — New director and a capital increase. Christian-Rodolfo Märtens becomes sole director. +1,200.00 €, to 5,512.40 €. ([BORME-A-2026-23-28](https://www.boe.es/diario_borme/txt.php?id=BORME-A-2026-23-28))
- **2026-05-07** — Attorney-in-fact appointed. Clio Beruete Concostrina. ([BORME-A-2026-91-28](https://www.boe.es/diario_borme/txt.php?id=BORME-A-2026-91-28))

## The ENISA loan

A participative loan of **€100,000** from ENISA (Empresa Nacional de Innovación, S.M.E., S.A.), signed on 2024-10-22, as published in [ENISA's public loan search](https://www.enisa.es/sobre-enisa/consuta-datos-publicos/). It is debt, not equity; what it costs is the interest, a financial expense. The record: [OPS-017](/operations/ops-017-the-enisa-loan).

| Quarter | Interest (net) |
|---|---|
| 2025-Q1 | €1,249.49 |
| 2025-Q2 | €1,263.37 |
| 2025-Q3 | €1,576.85 |
| 2025-Q4 | €1,576.85 |
| **2025** | **€5,666.56** |

## Money in

Each figure says its kind: real (booked or public), declared (the company's word, its document still to load), plan, or simulated.

| Date | What | Amount | Kind |
|---|---|---|---|
| 2024-02-16 | Share capital at incorporation | €3,000 | real |
| 2024-04-25 | First round (nominal €1,312.40, the rest share premium) | ≈ €100,000 | declared |
| 2026-01-28 | Second round (nominal €1,200.00, the rest share premium) | ≈ €120,000 | declared |
| 2024-10-22 | ENISA participative loan | €100,000 | real |
| 2025–2026 | Clients · Public sector · United States | ≈ €19,080 | declared |
| 2025–2026 | Clients · Training | ≈ €1,800 | declared |
| — | **Together** | **≈ €343,880** | — |

## Where the cash comes from

Cash in the bank on 2026-10-01: **€19,500**, declared — the company's word until the bank statement is loaded. Money in, less what went out, less an estimate of the books not loaded yet, should leave that balance (STD-036 LED-011). Amounts include VAT where it was charged.

| Step | Amount | Kind |
|---|---|---|
| Share capital at incorporation | €3,000 | real |
| First round, paid by the partners | €100,000 | declared |
| Second round, paid by the partners | €120,000 | declared |
| ENISA participative loan | €100,000 | real |
| Clients, 2024 | €2,178 | declared |
| Clients, 2025 | €19,080 | declared |
| Invoices received, 2025 | −€143,438 | real |
| Invoices received, July–September 2026 | −€2,489 | real |
| July–September 2026, lines partly projected | −€8,953 | estimate |
| Payroll, quarters with every payslip | −€58,185 | real |
| Payroll, quarters partly estimated | −€60,435 | estimate |
| Invoices received, 2024 | −€27,636 | estimate |
| Invoices received, January–June 2026 | −€22,885 | estimate |
| **Cash the books expect** | **€20,236** | estimate |
| Cash in the bank, 2026-10-01 | €19,500 | declared |
| **Difference not explained** | **€736** | — |

**The figures do not add up yet:** €736 is unexplained. It closes when the 2024 book, the January–June 2026 invoices and the bank statement are loaded.

## The next quarter, three ways

Three futures from today's monthly cost, three months ahead and no further (STD-036 LED-012). All simulated; the page lets you choose the month payroll ends and the income.

| Future | Cash, end 2026-10 | Cash, end 2026-11 | Cash, end 2026-12 | Runs out |
|---|---|---|---|---|
| Nothing changes | €14,242 | €8,985 | €3,727 | 2027-01-22 |
| Cuts in phases: events, studios, counsel and advisory stop from November; payroll ends at the end of October, one-off cost €2,700–€4,400 | €11,542 | €8,724 | €5,907 | 2027-03-03 |
| Income arrives: €3,000 a month from November | €14,242 | €11,985 | €9,727 | 2027-05-10 |


## Business plan

*Plan, drafted 2026-10-01.* Numen Games builds persistent virtual worlds for cities, schools and brands, on Numinia's open stack. It earns from projects, a world built for a client, and from hosting, the world kept alive afterwards. The plan is to live on projects first and on hosting later, so that each world sold keeps paying.

| Assumption | Value |
|---|---|
| Projects a year | 3 |
| Average project | €20,000 |
| Hosting a world, a month | €300 |
| Monthly cost | €6,000 |
| Growth a year | 25% |

## Grants

None: the national grants register (BDNS) lists nothing for B70735949, checked on 2026-09-30.
