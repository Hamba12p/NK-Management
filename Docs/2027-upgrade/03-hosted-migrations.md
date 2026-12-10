# Hosted migration register

Read-only inspection on 10 Dec 2026. All 44 versions below are recorded in the linked project. Migration version timestamps are identifiers, not proof of when a hosted application occurred. No hosted migration was applied by this task.

| Version | Recorded name |
| --- | --- |
| 20260811000000 | udada_hub |
| 20260811000001 | align_activity_log |
| 20260811000002 | recoverable_content_deletion |
| 20260822203257 | phase_1_foundations |
| 20260822203901 | phase_2_close_workflow_loops |
| 20260822204337 | phase_3_depth_and_compliance |
| 20260823000000 | profile_identity_and_attribution |
| 20260823023433 | fix_document_storage_read_policy |
| 20260901203747 | hub_class_scheduling |
| 20260901203749 | learner_attendance |
| 20260901203752 | hub_operations_depth |
| 20260902050557 | restrict_handle_new_user_execute |
| 20260922170751 | restrict_document_visibility |
| 20260922171213 | add_board_advisor_role |
| 20260922171215 | me_board_advisory |
| 20261015120000 | intern_access |
| 20261017070238 | obx_roster_and_auth_attempts |
| 20261017070239 | obx_progress_results_and_answers |
| 20261017070240 | obx_management_read_policies |
| 20261020181200 | allow_single_character_contributor_tags |
| 20261020230000 | task_attachments |
| 20261021000000 | task_completion_submissions |
| 20261024122253 | intern_access_start_date |
| 20261024145000 | obx_volunteer_phone_and_random_numbers |
| 20261026090000 | obx_open_registration |
| 20261026103300 | obx_staffhub_identity_and_flexible_registration |
| 20261026105800 | obx_legal_consent |
| 20261026115500 | obx_profile_link_schema |
| 20261026140000 | document_individual_assignments |
| 20261026160000 | staffhub_push_notifications |
| 20261028110000 | intern_manual_access_and_password_deadline |
| 20261116130000 | in_app_chat |
| 20261116140000 | chat_message_notifications |
| 20261116150000 | amina_chat_access |
| 20261116160000 | board_advisory_chat_access |
| 20261117112900 | team_chat |
| 20261117120000 | chat_message_attachments |
| 20261117130000 | founder_chat_access |
| 20261120100000 | intern_chat_access |
| 20261128110000 | document_access_requests |
| 20261128120000 | notification_resource_deep_links |
| 20261209140433 | hub_teaching_programmes |
| 20261209140436 | hub_enrolment_workflow |
| 20261209140438 | hub_teaching_rotation |

The previous 41-version review ended at `20261128120000`. The additional versions are `20261209140433`, `20261209140436` and `20261209140438`. The historical review is now stale. The migration table does not identify the operator or establish an application timestamp; neither is inferred.

## Verified table existence

- `public.equipment`: exists; RLS enabled: yes.
- `public.hub_class_rotation`: exists; RLS enabled: yes.
- `public.hub_class_sessions`: exists; RLS enabled: yes.
- `public.hub_classes`: exists; RLS enabled: yes.
- `public.hub_curriculum`: exists; RLS enabled: yes.
- `public.hub_enrolment_notes`: exists; RLS enabled: yes.
- `public.hub_learner_registration`: exists; RLS enabled: yes.
- `public.hub_lessons`: exists; RLS enabled: yes.
- `public.hub_programmes`: exists; RLS enabled: yes.
- `public.hub_session_assignments`: exists; RLS enabled: yes.
- `public.hub_session_support`: exists; RLS enabled: yes.
- `public.hub_task_progress`: exists; RLS enabled: yes.
- `public.learner_attendance`: exists; RLS enabled: yes.
- `public.learner_enrolments`: exists; RLS enabled: yes.
- `public.learner_guardian_contacts`: exists; RLS enabled: yes.
- `public.learner_progress`: exists; RLS enabled: yes.
- `public.learners`: exists; RLS enabled: yes.
- `public.volunteer_profiles`: exists; RLS enabled: yes.

Classes, learners, sessions and equipment each have zero rows. Programme/lesson tables exist; their row counts were not needed for this inspection. A `hub_private` schema holds teaching helpers on the hosted database; this is additional schema drift beyond the version register. No claim is made that migration records prove every live definition matches the repository.

The new local migration `20261210173954_r02_trusted_signup_roles.sql` is **not recorded remotely**. The local repository now has 45 migration files.
