-- Privileged Cloud check; all temporary task rows roll back, no HTTP or episodes.
DO $check$
DECLARE task uuid := gen_random_uuid(); lease_id uuid := gen_random_uuid(); owner_id uuid; feed uuid; value text;
BEGIN
 SELECT user_id INTO owner_id FROM public.user_roles WHERE role='source_owner';
 SELECT id INTO feed FROM public.podcast_feeds WHERE user_id=owner_id ORDER BY id LIMIT 1;
 IF feed IS NULL THEN RAISE EXCEPTION 'Existing owner feed required'; END IF;
 BEGIN
  INSERT INTO public.podcast_refresh_tasks(id,user_id,podcast_feed_id,day,state,lease)
   VALUES(task,owner_id,feed,'1800-01-01','working',lease_id);
  IF public.finish_podcast_refresh_with_reason(task,gen_random_uuid(),false,'direct_response:429') THEN RAISE EXCEPTION 'Wrong lease accepted'; END IF;
  IF NOT public.finish_podcast_refresh_with_reason(task,lease_id,false,'direct_response:403;reader_response:429') THEN RAISE EXCEPTION 'Valid failure rejected'; END IF;
  SELECT failure_reason INTO value FROM public.podcast_refresh_tasks WHERE id=task AND state='failed' AND lease IS NULL;
  IF value IS DISTINCT FROM 'direct_response:403;reader_response:429' THEN RAISE EXCEPTION 'Reason not saved'; END IF;
  IF public.finish_podcast_refresh_with_reason(task,lease_id,true,'') THEN RAISE EXCEPTION 'Completed task replayed'; END IF;
  UPDATE public.podcast_refresh_tasks SET state='working',lease=lease_id WHERE id=task;
  PERFORM public.finish_podcast_refresh_with_reason(task,lease_id,false,'https://private.example.com/provider-content');
  SELECT failure_reason INTO value FROM public.podcast_refresh_tasks WHERE id=task;
  IF value IS DISTINCT FROM 'unknown' THEN RAISE EXCEPTION 'Unsafe reason retained'; END IF;
  UPDATE public.podcast_refresh_tasks SET state='working',lease=lease_id WHERE id=task;
  PERFORM public.finish_podcast_refresh_with_reason(task,lease_id,true,'reader_response:429');
  IF EXISTS(SELECT 1 FROM public.podcast_refresh_tasks WHERE id=task AND (state<>'done' OR failure_reason IS NOT NULL)) THEN RAISE EXCEPTION 'Success retained failure'; END IF;
  IF has_function_privilege('anon','public.finish_podcast_refresh_with_reason(uuid,uuid,boolean,text)','EXECUTE') OR has_function_privilege('authenticated','public.finish_podcast_refresh_with_reason(uuid,uuid,boolean,text)','EXECUTE') THEN RAISE EXCEPTION 'Task completion exposed'; END IF;
  RAISE EXCEPTION 'reason_test_rollback';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'reason_test_rollback' THEN RAISE; END IF;
 END;
END $check$;
