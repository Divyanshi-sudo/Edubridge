-- Group tasks are shared work items; no teammate is assigned as an owner.
CREATE TABLE IF NOT EXISTS public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.edi_groups(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  due_date date,
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'review', 'done')),
  assignee_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  completed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);

ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '';

ALTER TABLE public.tasks
  ALTER COLUMN assignee_id DROP NOT NULL;

ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS completed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON public.tasks TO authenticated;

DROP POLICY IF EXISTS "Group members can read group tasks" ON public.tasks;
CREATE POLICY "Group members can read group tasks"
  ON public.tasks FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = tasks.group_id
        AND gm.user_id = auth.uid()
        AND gm.membership_role IN ('student', 'guide')
    )
  );

DROP POLICY IF EXISTS "Group members can add group tasks" ON public.tasks;
CREATE POLICY "Group members can add group tasks"
  ON public.tasks FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = tasks.group_id
        AND gm.user_id = auth.uid()
        AND gm.membership_role IN ('student', 'guide')
    )
  );

DROP POLICY IF EXISTS "Group members can update group tasks" ON public.tasks;
CREATE POLICY "Group members can update group tasks"
  ON public.tasks FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = tasks.group_id
        AND gm.user_id = auth.uid()
        AND gm.membership_role IN ('student', 'guide')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = tasks.group_id
        AND gm.user_id = auth.uid()
        AND gm.membership_role IN ('student', 'guide')
    )
  );
