-- Reading the inventory: the select policy of inventory_items asked for `container_id IN (SELECT
-- c.id FROM containers c)`. Because the subquery runs under the containers' own RLS, Postgres
-- can't turn it into a join: it builds the list of every container the caller may read, then
-- looks each entry up in it, so one read of a backpack cost as much as reading them all (69 ms
-- against 0.36 ms with 10,000 containers). The same rule written as a correlated EXISTS is
-- planned per entry, through the index on container_id.
--
-- Same access, nothing else changes: an entry is readable exactly when its container is readable
-- (the containers' policies still apply inside the subquery). ALTER POLICY swaps the expression
-- in one statement, so there is no moment without the policy. Old and new app code are both fine
-- with it: no column, function or signature changes.

ALTER POLICY "inventory_items_select_readable_container" ON public.inventory_items
  USING (
    EXISTS (
      SELECT 1 FROM public.containers AS c
      WHERE c.id = inventory_items.container_id
    )
  );
