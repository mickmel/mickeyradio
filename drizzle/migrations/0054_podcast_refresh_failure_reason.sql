ALTER TABLE public.podcast_refresh_tasks ADD COLUMN failure_reason text;
CREATE OR REPLACE FUNCTION public.finish_podcast_refresh_with_reason(p_id uuid, p_lease uuid, p_ok boolean, p_reason text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NOT public.finish_podcast_refresh(p_id,p_lease,p_ok) THEN RETURN false; END IF;
 UPDATE public.podcast_refresh_tasks SET failure_reason = CASE WHEN p_ok THEN NULL WHEN p_reason ~ '^[a-z_]+(:[0-9]{3})?(;[a-z_]+(:[0-9]{3})?)?$' THEN left(p_reason,100) ELSE 'unknown' END WHERE id=p_id;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.finish_podcast_refresh_with_reason(uuid,uuid,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finish_podcast_refresh_with_reason(uuid,uuid,boolean,text) TO service_role;