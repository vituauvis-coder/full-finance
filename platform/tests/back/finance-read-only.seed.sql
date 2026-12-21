-- Fixtures sintéticas. Sem dados financeiros reais.
INSERT INTO users (id, email, name, password_hash) VALUES
    ('11111111-1111-1111-1111-111111111111', 'millena.synth@example.test', 'Millena Sintetica', 'x'),
    ('22222222-2222-2222-2222-222222222222', 'alex.synth@example.test', 'Alex Sintetico', 'x'),
    ('33333333-3333-3333-3333-333333333333', 'outsider.synth@example.test', 'Outsider Sintetico', 'x');

INSERT INTO households (id, name) VALUES
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Casa sintetica'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Casa outsider');

INSERT INTO household_members (household_id, user_id, role) VALUES
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner'),
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'member'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '33333333-3333-3333-3333-333333333333', 'owner');

INSERT INTO categories (id, user_id, name, type, is_default) VALUES
    ('d1111111-1111-1111-1111-111111111101', '11111111-1111-1111-1111-111111111111', 'Salario', 'GAIN', TRUE),
    ('d1111111-1111-1111-1111-111111111102', '11111111-1111-1111-1111-111111111111', 'Extra', 'GAIN', TRUE),
    ('d1111111-1111-1111-1111-111111111201', '11111111-1111-1111-1111-111111111111', 'Alimentacao', 'EXPENSE', TRUE),
    ('d1111111-1111-1111-1111-111111111202', '11111111-1111-1111-1111-111111111111', 'Tecnologia', 'EXPENSE', TRUE);

INSERT INTO subcategories (id, user_id, category_id, name, is_default) VALUES
    ('d1111111-1111-1111-1111-111111111103', '11111111-1111-1111-1111-111111111111', 'd1111111-1111-1111-1111-111111111101', 'Mensal', TRUE),
    ('d1111111-1111-1111-1111-111111111204', '11111111-1111-1111-1111-111111111111', 'd1111111-1111-1111-1111-111111111201', 'Mercado', TRUE);

INSERT INTO accounts (id, user_id, household_id, holder_user_id, name, type, initial_balance, wallet_functions, is_primary_cash) VALUES
    ('a1111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'Conta Millena', 'conta_corrente', 1000, '["corrente"]', TRUE),
    ('a2222222-2222-2222-2222-222222222222', '22222222-2222-2222-2222-222222222222', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'Conta Alex', 'conta_corrente', 800, '["corrente"]', TRUE),
    ('a3333333-3333-3333-3333-333333333333', '33333333-3333-3333-3333-333333333333', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '33333333-3333-3333-3333-333333333333', 'Conta Outsider', 'conta_corrente', 50, '["corrente"]', TRUE),
    ('c1111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'Cartao Millena', 'cartao_credito', 0, '["credito"]', FALSE);

UPDATE accounts SET linked_account_id = 'a1111111-1111-1111-1111-111111111111', "limit" = 5000, close_day = 3, due_day = 10
WHERE id = 'c1111111-1111-1111-1111-111111111111';

INSERT INTO expenses (id, user_id, account_id, category, subcategory, amount, description, date, is_paid, installment_count, recurrence_group_id, reference_only) VALUES
    ('e1111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'a1111111-1111-1111-1111-111111111111', 'Alimentacao', 'Mercado', 120.50, 'Feira', '2026-12-01', TRUE, 1, NULL, FALSE),
    ('e2222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'c1111111-1111-1111-1111-111111111111', 'Tecnologia', NULL, 1080, 'Notebook', '2026-11-15', FALSE, 6, 'grp-notebook', TRUE),
    ('e3333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222', 'a2222222-2222-2222-2222-222222222222', 'Alimentacao', NULL, 40, 'Cafe Alex', '2026-12-02', TRUE, 1, NULL, FALSE),
    ('e4444444-4444-4444-4444-444444444444', '33333333-3333-3333-3333-333333333333', 'a3333333-3333-3333-3333-333333333333', 'Outros', NULL, 9, 'Segredo outsider', '2026-12-03', TRUE, 1, NULL, FALSE),
    ('e5555555-5555-5555-5555-555555555555', '11111111-1111-1111-1111-111111111111', 'a1111111-1111-1111-1111-111111111111', 'Cofrinhos', 'Pool', 200, 'Reserva Pool', '2026-12-01', TRUE, 1, NULL, FALSE);

INSERT INTO gains (id, user_id, account_id, category, amount, description, date, is_paid) VALUES
    ('b1111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'a1111111-1111-1111-1111-111111111111', 'Salario', 6200, 'Salario', '2026-12-05', TRUE);

INSERT INTO expense_split_requests (id, source_expense_id, requester_user_id, recipient_user_id, amount, status, split_scope) VALUES
    ('f1111111-1111-1111-1111-111111111111', 'e1111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 60.25, 'PENDING', 'FULL_EXPENSE');

INSERT INTO user_notifications (id, user_id, kind, title, detail) VALUES
    ('d1111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'split_request', 'Divisao pendente', 'Alex pediu para dividir Feira');

INSERT INTO cofrinho_buckets (id, user_id, name, color_key, icon, sort_order, yield_multiplier, kind, trip_id) VALUES
    ('c0111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'Fundo Emergencia', 'emerald', 'fa-shield-halved', 1, 1.015, 'emergencia', NULL),
    ('c0222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'Lisboa', 'rose', 'fa-plane', 2, 1.0, 'viagem', '71111111-1111-1111-1111-111111111111'),
    ('c0333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222', 'Reserva Alex', 'violet', 'fa-piggy-bank', 0, 1, 'reserva', NULL);

INSERT INTO cofrinho_applications (id, user_id, bucket_id, reference_month, amount, account_id, status) VALUES
    ('c1111111-aaaa-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'c0111111-1111-1111-1111-111111111111', '2026-12-01', 200, 'a1111111-1111-1111-1111-111111111111', 'posted');

INSERT INTO cofrinho_bucket_goals (id, user_id, bucket_id, year, target_amount, achieved_amount, target_deadline, status) VALUES
    ('c0111111-bbbb-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'c0111111-1111-1111-1111-111111111111', 2026, 5000, 200, '2026-12-31', 'active');

INSERT INTO cofrinho_monthly_balances (id, user_id, bucket_id, account_id, reference_month, principal_amount, balance_with_yield) VALUES
    ('c0111111-cccc-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'c0111111-1111-1111-1111-111111111111', 'a1111111-1111-1111-1111-111111111111', '2026-12-01', 200, 203);

INSERT INTO trips (id, user_id, household_id, title, starts_on, ends_on, budget_caps, payload) VALUES
    ('71111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Lisboa', '2027-03-10', '2027-03-20', '{"total":4000}', '{"participants":[{"id":"11111111-1111-1111-1111-111111111111","userId":"11111111-1111-1111-1111-111111111111","name":"Millena Sintetica","role":"owner"},{"id":"22222222-2222-2222-2222-222222222222","userId":"22222222-2222-2222-2222-222222222222","name":"Alex Sintetico","role":"member"}],"expenses":[{"id":"te-1","amount":90,"description":"Hotel","spentOn":"2026-12-10","paidFromCofrinho":true,"userId":"11111111-1111-1111-1111-111111111111"}]}'),
    ('72222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Viagem secreta', '2027-01-01', '2027-01-05', '{}', '{"participants":[{"userId":"33333333-3333-3333-3333-333333333333","role":"owner"}]}');
