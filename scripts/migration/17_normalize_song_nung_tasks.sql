-- Normalize pending Auto Song nung tasks (status <> 'done', rule_id IN ('song_nung_draft', 'song_nung_needed'))
-- Consolidates duplicates per vehicle, preserves assignee/due dates/notes/activity history,
-- and leaves manual tasks (rule_id IS NULL) and completed history (status = 'done') untouched.

DO $$
DECLARE
  v_rec RECORD;
  v_primary_id uuid;
  v_merged_assignee uuid;
  v_merged_due_date date;
  v_merged_due_time time;
  v_merged_desc text;
  v_expected_title text;
  v_dup_ids uuid[];
BEGIN
  FOR v_rec IN
    SELECT DISTINCT
      t.vehicle_id,
      cs.song_nung_result_status,
      cs.song_nung_location
    FROM public.tasks AS t
    LEFT JOIN LATERAL (
      SELECT c.song_nung_result_status, c.song_nung_location
      FROM public.check_sheets AS c
      WHERE c.vehicle_id = t.vehicle_id
        AND c.type = 'in'
      ORDER BY c.created_at DESC
      LIMIT 1
    ) AS cs ON true
    WHERE t.vehicle_id IS NOT NULL
      AND t.status <> 'done'
      AND t.rule_id IN ('song_nung_draft', 'song_nung_needed')
  LOOP
    -- 1. If latest input checksheet is 'printed', mark any pending Song nung tasks done.
    IF v_rec.song_nung_result_status = 'printed' THEN
      UPDATE public.tasks
      SET status = 'done', deferred = false
      WHERE vehicle_id = v_rec.vehicle_id
        AND status <> 'done'
        AND rule_id IN ('song_nung_draft', 'song_nung_needed');
      CONTINUE;
    END IF;

    -- 2. If latest input checksheet is 'none', keep 'song_nung_needed' logic intact (dedup if >1 pending).
    IF v_rec.song_nung_result_status = 'none' THEN
      SELECT id INTO v_primary_id
      FROM public.tasks
      WHERE vehicle_id = v_rec.vehicle_id
        AND status <> 'done'
        AND rule_id IN ('song_nung_needed', 'song_nung_draft')
      ORDER BY
        CASE WHEN rule_id = 'song_nung_needed' THEN 0 ELSE 1 END,
        CASE WHEN status = 'doing' THEN 0 ELSE 1 END,
        CASE WHEN assignee_id IS NOT NULL THEN 0 ELSE 1 END,
        created_at ASC
      LIMIT 1;

      IF v_primary_id IS NOT NULL THEN
        SELECT
          COALESCE(p.assignee_id, (SELECT d.assignee_id FROM public.tasks d WHERE d.vehicle_id = v_rec.vehicle_id AND d.status <> 'done' AND d.rule_id IN ('song_nung_needed', 'song_nung_draft') AND d.assignee_id IS NOT NULL LIMIT 1)),
          COALESCE(p.due_date, (SELECT d.due_date FROM public.tasks d WHERE d.vehicle_id = v_rec.vehicle_id AND d.status <> 'done' AND d.rule_id IN ('song_nung_needed', 'song_nung_draft') AND d.due_date IS NOT NULL LIMIT 1)),
          COALESCE(p.due_time, (SELECT d.due_time FROM public.tasks d WHERE d.vehicle_id = v_rec.vehicle_id AND d.status <> 'done' AND d.rule_id IN ('song_nung_needed', 'song_nung_draft') AND d.due_time IS NOT NULL LIMIT 1))
        INTO v_merged_assignee, v_merged_due_date, v_merged_due_time
        FROM public.tasks p
        WHERE p.id = v_primary_id;

        UPDATE public.tasks
        SET rule_id = 'song_nung_needed',
            title = 'Đi song nưng ngay',
            priority = 'high',
            deferred = false,
            assignee_id = v_merged_assignee,
            due_date = v_merged_due_date,
            due_time = v_merged_due_time
        WHERE id = v_primary_id;

        SELECT ARRAY_AGG(id) INTO v_dup_ids
        FROM public.tasks
        WHERE vehicle_id = v_rec.vehicle_id
          AND status <> 'done'
          AND rule_id IN ('song_nung_needed', 'song_nung_draft')
          AND id <> v_primary_id;

        IF v_dup_ids IS NOT NULL AND array_length(v_dup_ids, 1) > 0 THEN
          UPDATE public.task_activity_logs
          SET task_id = v_primary_id
          WHERE task_id = ANY(v_dup_ids);

          DELETE FROM public.tasks
          WHERE id = ANY(v_dup_ids);
        END IF;
      END IF;
      CONTINUE;
    END IF;

    -- 3. For 'draft' (or missing checksheet status with pending song_nung_draft): consolidate into 1 song_nung_draft task.
    v_expected_title := CASE
      WHEN v_rec.song_nung_location = 'big_lot' THEN 'Cần in Song nưng Bãi lớn'
      WHEN v_rec.song_nung_location = 'near_dirt_lot' THEN 'Cần in Song nưng gần bãi đất'
      ELSE 'Cần in Song nưng – Chưa chọn địa điểm'
    END;

    SELECT id INTO v_primary_id
    FROM public.tasks
    WHERE vehicle_id = v_rec.vehicle_id
      AND status <> 'done'
      AND rule_id IN ('song_nung_draft', 'song_nung_needed')
    ORDER BY
      CASE WHEN rule_id = 'song_nung_draft' THEN 0 ELSE 1 END,
      CASE WHEN status = 'doing' THEN 0 ELSE 1 END,
      CASE WHEN assignee_id IS NOT NULL THEN 0 ELSE 1 END,
      created_at ASC
    LIMIT 1;

    IF v_primary_id IS NOT NULL THEN
      SELECT
        COALESCE(p.assignee_id, (SELECT d.assignee_id FROM public.tasks d WHERE d.vehicle_id = v_rec.vehicle_id AND d.status <> 'done' AND d.rule_id IN ('song_nung_draft', 'song_nung_needed') AND d.assignee_id IS NOT NULL LIMIT 1)),
        COALESCE(p.due_date, (SELECT d.due_date FROM public.tasks d WHERE d.vehicle_id = v_rec.vehicle_id AND d.status <> 'done' AND d.rule_id IN ('song_nung_draft', 'song_nung_needed') AND d.due_date IS NOT NULL LIMIT 1)),
        COALESCE(p.due_time, (SELECT d.due_time FROM public.tasks d WHERE d.vehicle_id = v_rec.vehicle_id AND d.status <> 'done' AND d.rule_id IN ('song_nung_draft', 'song_nung_needed') AND d.due_time IS NOT NULL LIMIT 1)),
        COALESCE(NULLIF(p.description, ''), 'Đã có bản nháp song nưng, cần in bản chính')
      INTO v_merged_assignee, v_merged_due_date, v_merged_due_time, v_merged_desc
      FROM public.tasks p
      WHERE p.id = v_primary_id;

      UPDATE public.tasks
      SET rule_id = 'song_nung_draft',
          title = v_expected_title,
          description = v_merged_desc,
          priority = 'high',
          deferred = false,
          assignee_id = v_merged_assignee,
          due_date = v_merged_due_date,
          due_time = v_merged_due_time
      WHERE id = v_primary_id;

      SELECT ARRAY_AGG(id) INTO v_dup_ids
      FROM public.tasks
      WHERE vehicle_id = v_rec.vehicle_id
        AND status <> 'done'
        AND rule_id IN ('song_nung_draft', 'song_nung_needed')
        AND id <> v_primary_id;

      IF v_dup_ids IS NOT NULL AND array_length(v_dup_ids, 1) > 0 THEN
        UPDATE public.task_activity_logs
        SET task_id = v_primary_id
        WHERE task_id = ANY(v_dup_ids);

        DELETE FROM public.tasks
        WHERE id = ANY(v_dup_ids);
      END IF;
    END IF;
  END LOOP;
END $$;
