-- The storefront loads contact details without a signed-in session.
-- Keep other settings private unless they have their own public-read policy.
create policy "public reads store contact" on public.settings for select
  using (key = 'store.contact');

-- Match the owner/staff access allowed by /admin/settings.
create policy "commerce inserts store contact" on public.settings for insert
  with check (
    key = 'store.contact'
    and public.has_role(array['owner', 'staff']::public.staff_role[])
  );

create policy "commerce updates store contact" on public.settings for update
  using (
    key = 'store.contact'
    and public.has_role(array['owner', 'staff']::public.staff_role[])
  )
  with check (
    key = 'store.contact'
    and public.has_role(array['owner', 'staff']::public.staff_role[])
  );
