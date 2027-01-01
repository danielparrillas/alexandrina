<script lang="ts">
  import { ADMIN_ROLES, type AdminRole } from '@repo/shared/schemas';
  import type { InferResponseType } from 'hono/client';
  import { api, unwrap } from '#lib/api.ts';
  import Dialog from '#lib/components/Dialog.svelte';
  import { errorText, invalidFields } from '#lib/errors.ts';
  import { i18n } from '#lib/i18n.svelte.ts';
  import { session } from '#lib/session.svelte.ts';
  import { toast } from '#lib/toast/toast.svelte.ts';

  type User = InferResponseType<typeof api.admin.users.$get, 200>['items'][number];

  let users = $state<User[]>([]);
  let error = $state('');
  let email = $state('');
  let name = $state('');
  let role = $state<AdminRole>('EDITOR');
  let invalid = $state<Set<string>>(new Set());
  let busy = $state(false);
  let toDeactivate = $state<User | null>(null);
  let confirmOpen = $state(false);

  async function load() {
    try {
      users = (await unwrap(api.admin.users.$get())).items;
    } catch (e) {
      error = errorText(e);
    }
  }

  $effect(() => {
    if (session.isAdmin) load();
  });

  async function add(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    invalid = new Set();
    try {
      // Los correos se guardan en minúsculas.
      await unwrap(api.admin.users.$post({ json: { email: email.trim().toLowerCase(), name: name.trim(), role } }));
      email = '';
      name = '';
      role = 'EDITOR';
      await load();
    } catch (e) {
      toast.error(errorText(e));
      invalid = invalidFields(e);
    } finally {
      busy = false;
    }
  }

  async function patch(user: User, json: { role?: AdminRole; isActive?: boolean }) {
    try {
      await unwrap(api.admin.users[':id'].$patch({ param: { id: user.id }, json }));
    } catch (e) {
      toast.error(errorText(e));
    }
    await load();
  }
</script>

<h1>{i18n.t.users.title}</h1>

{#if !session.isAdmin}
  <div class="alert warning">{i18n.t.app.noPermission}</div>
{:else}
  <form class="card" onsubmit={add}>
    <h2>{i18n.t.users.add}</h2>
    <div class="grid-2">
      <div class="field">
        <label for="email">{i18n.t.users.email}</label>
        <input id="email" type="email" required bind:value={email} aria-invalid={invalid.has('email')} />
      </div>
      <div class="field">
        <label for="name">{i18n.t.users.name}</label>
        <input id="name" required maxlength="120" bind:value={name} aria-invalid={invalid.has('name')} />
      </div>
      <div class="field">
        <label for="role">{i18n.t.users.role}</label>
        <select id="role" bind:value={role}>
          {#each ADMIN_ROLES as value (value)}<option {value}>{i18n.t.roles[value]}</option>{/each}
        </select>
      </div>
    </div>
    <p class="hint">{i18n.t.users.addHint}</p>
    <button class="btn primary" type="submit" disabled={busy}>{i18n.t.users.add}</button>
  </form>

  {#if error}<div class="alert error" role="alert">{error}</div>{/if}

  <table>
    <thead>
      <tr>
        <th>{i18n.t.users.name}</th>
        <th>{i18n.t.users.email}</th>
        <th>{i18n.t.users.role}</th>
        <th></th>
      </tr>
    </thead>
    <tbody>
      {#each users as user (user.id)}
        <tr class={{ inactive: !user.isActive }}>
          <td>
            {user.name}
            {#if user.id === session.user?.id}<span class="badge">{i18n.t.users.you}</span>{/if}
            {#if !user.isActive}<span class="badge danger">{i18n.t.users.inactive}</span>{/if}
          </td>
          <td>{user.email}</td>
          <td>
            <select
              value={user.role}
              aria-label={i18n.t.users.role}
              onchange={(event) => {
                const value = ADMIN_ROLES.find((r) => r === event.currentTarget.value);
                if (value) patch(user, { role: value });
              }}
            >
              {#each ADMIN_ROLES as value (value)}<option {value}>{i18n.t.roles[value]}</option>{/each}
            </select>
          </td>
          <td class="actions">
            {#if user.isActive}
              <button type="button" class="btn small danger" onclick={() => {
                  toDeactivate = user;
                  confirmOpen = true;
                }}>{i18n.t.users.deactivate}</button>
            {:else}
              <button type="button" class="btn small" onclick={() => patch(user, { isActive: true })}>{i18n.t.users.activate}</button>
            {/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
{/if}

<Dialog bind:open={confirmOpen} title={i18n.t.users.deactivate}>
  <p>{toDeactivate ? i18n.t.users.deactivateConfirm(toDeactivate.name) : ''}</p>
  {#snippet actions()}
    <button type="button" class="btn" onclick={() => (confirmOpen = false)}>{i18n.t.app.cancel}</button>
    <button
      type="button"
      class="btn primary"
      onclick={async () => {
        const user = toDeactivate;
        confirmOpen = false;
        if (user) await patch(user, { isActive: false });
      }}>{i18n.t.users.deactivate}</button
    >
  {/snippet}
</Dialog>

<style>
  select {
    width: auto;
  }
  .actions {
    text-align: right;
  }
  tr.inactive td {
    color: var(--muted);
  }
</style>
