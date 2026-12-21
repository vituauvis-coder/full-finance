-- Incremento centralizado de revision em UPDATE (evita esquecer em algum SET).
CREATE OR REPLACE FUNCTION bump_finance_movement_revision()
RETURNS TRIGGER AS $$
BEGIN
    NEW.revision := OLD.revision + 1;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS gains_revision_bump ON gains;
CREATE TRIGGER gains_revision_bump
    BEFORE UPDATE ON gains
    FOR EACH ROW
    EXECUTE FUNCTION bump_finance_movement_revision();

DROP TRIGGER IF EXISTS expenses_revision_bump ON expenses;
CREATE TRIGGER expenses_revision_bump
    BEFORE UPDATE ON expenses
    FOR EACH ROW
    EXECUTE FUNCTION bump_finance_movement_revision();