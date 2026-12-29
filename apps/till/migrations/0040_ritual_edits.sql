-- Allow title and schedule changes on open encounters only. Keep 0035's
-- erasure path and forbid changing content in the cancellation itself.
DROP TRIGGER rituals_cancelled_once;
CREATE TRIGGER rituals_cancelled_once BEFORE UPDATE ON rituals
WHEN (OLD.cancelled_at IS NOT NULL OR NEW.id<>OLD.id OR NEW.community_id<>OLD.community_id
 OR NEW.mode<>OLD.mode OR NEW.where_text<>OLD.where_text OR NEW.note IS NOT OLD.note
 OR NEW.world_id IS NOT OLD.world_id OR NEW.created_by<>OLD.created_by OR NEW.created_at<>OLD.created_at
 OR (NEW.cancelled_at IS NOT NULL AND (NEW.title<>OLD.title OR NEW.starts<>OLD.starts
     OR NEW.ends<>OLD.ends OR NEW.all_day<>OLD.all_day)))
 AND NOT EXISTS (SELECT 1 FROM personal_erasure_requests WHERE alias IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'only an open encounter can be rescheduled or cancelled'); END;
