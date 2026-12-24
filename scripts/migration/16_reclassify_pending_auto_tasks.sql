-- Reclassify existing untouched pending Auto tasks (status = 'todo', rule_id IS NOT NULL)
-- according to the VT AUTO input checksheet classification rules.
-- Preserves: done/doing tasks, manually edited tasks, assignees, due dates, and no duplicates.
UPDATE public.tasks AS t
SET
  priority = CASE
    WHEN v.status = 'deposited' THEN
      CASE
        WHEN base.base_priority = 'low' THEN 'medium'::public.task_priority
        WHEN base.base_priority = 'medium' THEN 'high'::public.task_priority
        ELSE base.base_priority::public.task_priority
      END
    ELSE base.base_priority::public.task_priority
  END,
  deferred = CASE
    WHEN v.status = 'deposited' THEN false
    ELSE base.base_deferred
  END
FROM (
  SELECT
    t2.id,
    t2.vehicle_id,
    CASE
      -- Chưa làm – Làm gấp
      WHEN t2.rule_id IN ('in_engine_wash', 'song_nung_needed', 'in_engine_oil_low', 'in_den_pha_cot_error') THEN 'high'
      -- Chưa làm – Ưu tiên hơn
      WHEN t2.rule_id IN (
        'in_paint_needed', 'in_screen_broken', 'song_nung_draft',
        'in_undercarriage_very_rusty', 'in_smartkey_damaged',
        'in_rear_camera_broken', 'in_rear_camera_blurry',
        'in_rear_sensor_broken', 'in_rear_sensor_none',
        'in_suoi_ghe_broken', 'in_cua_so_error', 'in_ghe_chinh_dien_error'
      ) THEN 'medium'
      -- Chưa cần làm ngay – Cứ từ từ
      WHEN t2.rule_id IN (
        'in_battery_soc_low', 'in_tire_bad', 'in_tire_not_inflated',
        'in_dieuhoa_need_gas', 'in_fuel_empty', 'in_interior_torn',
        'in_interior_dirty', 'in_dashcam_none', 'in_dashcam_maybe',
        'in_cabin_air_filter_dirty', 'in_motor_guong_nut_bam_error'
      ) THEN 'low'
      ELSE NULL
    END AS base_priority,
    CASE
      WHEN t2.rule_id IN (
        'in_battery_soc_low', 'in_tire_bad', 'in_tire_not_inflated',
        'in_dieuhoa_need_gas', 'in_fuel_empty', 'in_interior_torn',
        'in_interior_dirty', 'in_dashcam_none', 'in_dashcam_maybe',
        'in_cabin_air_filter_dirty', 'in_motor_guong_nut_bam_error'
      ) THEN true
      ELSE false
    END AS base_deferred
  FROM public.tasks AS t2
  WHERE t2.status = 'todo'
    AND t2.rule_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1
      FROM public.task_activity_logs AS l
      WHERE l.task_id = t2.id
        AND l.action <> 'Tạo nhiệm vụ'
    )
) AS base
LEFT JOIN public.vehicles AS v ON v.id = base.vehicle_id
WHERE t.id = base.id
  AND base.base_priority IS NOT NULL;
