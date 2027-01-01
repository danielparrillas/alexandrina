<script lang="ts">
  import Pencil from '@lucide/svelte/icons/pencil';
  import UserPlus from '@lucide/svelte/icons/user-plus';
  import { ADMIN_ROLES } from '@repo/shared/schemas';
  import type { InferResponseType } from 'hono/client';
  import { api, unwrap } from '#lib/api.ts';
  import Dialog from '#lib/components/Dialog.svelte';
  import Sheet from '#lib/components/Sheet.svelte';
  import { errorText, invalidFields } from '#lib/errors.ts';
  import { i18n } from '#lib/i18n.svelte.ts';
  import { session } from '#lib/session.svelte.ts';
  import { toast } from '#lib/toast/toast.svelte.ts';
  import { emptyUserForm, userChanges, userCreatePayload, type UserForm } from '#lib/users.ts';

  type User = InferResponseType<typeof api.admin.users.$get, 200>['items'][number];

  let users = $state<User[]>([]);
  let error = $state('');
  let toDeactivate = $state<User | null>(null);
  let confirmOpen = $state(false);

  // Formulario en el panel lateral: `editing` es null al autorizar un correo nuevo.
  let sheetOpen = $state(false);
  let editing = $state<User | null>(null);
  let form = $state<UserForm>(emptyUserForm());
  let invalid = $state<Set<string>>(new Set());
  let busy = $state(false);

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

  function openCreate() {
    editing = null;
    form = emptyUserForm();
    invalid = new Set();
    sheetOpen = true;
  }

  function openEdit(user: User) {
    editing = user;
    form = { email: user.email, name: user.name, role: user.role };
    invalid = new Set();
    sheetOpen = true;
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    invalid = new Set();
    try {
      if (editing) {
        const changes = userChanges({ email: editing.email, name: editing.name, role: editing.role }, form);
        if (changes) await unwrap(api.admin.users[':id'].$patch({ param: { id: editing.id }, json: changes }));
        toast.success(i18n.t.app.saved);
      } else {
        await unwrap(api.admin.users.$post({ json: userCreatePayload(form) }));
        toast.success(i18n.t.users.added);
      }
      sheetOpen = false;
      await load();
    } catch (e) {
      toast.error(errorText(e));
      invalid = invalidFields(e);
    } finally {
      busy = false;
    }
  }

  async function setActive(user: User, isActive: boolean) {
    try {
      await unwrap(api.admin.users[':id'].$patch({ param: { id: user.id }, json: { isActive } }));
    } catch (e) {
      toast.error(errorText(e));
    }
    await load();
  }
</script>

<div class="row head">
  <h1 class="grow">{i18n.t.users.title}</h1>
  {#if session.isAdmin}
    <button type="button" class="btn primary" onclick={openCreate}><UserPlus size={16} /> {i18n.t.users.add}</button>
  {/if}
</div>

{#if !session.isAdmin}
  <div class="alert warning">{i18n.t.app.noPermission}</div>
{:else}
  {#if error}<div class="alert error" role="alert">{error}</div>{/if}

  <div class="table">
    <table class="stack">
      <thead>
        <tr>
          <th>{i18n.t.users.name}</th>
          <th>{i18n.t.users.email}</th>
          <th>{i18n.t.users.role}</th>
          <th>{i18n.t.users.status}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        {#each users as user (user.id)}
          {@render row(user)}
        {/each}
      </tbody>
    </table>
  </div>
{/if}

{#snippet row(user: User)}
  <tr class={{ inactive: !user.isActive }}>
    <td class="lead">
      {user.name}
      {#if user.id === session.user?.id}<span class="badge">{i18n.t.users.you}</span>{/if}
    </td>
    <td class="email">{user.email}</td>
    <td class="lead"><span class={{ badge: true, admin: user.role === 'ADMIN' }}>{i18n.t.roles[user.role]}</span></td>
    <td class="lead">
      <span class={{ badge: true, success: user.isActive, danger: !user.isActive }}>
        {user.isActive ? i18n.t.users.active : i18n.t.users.inactive}
      </span>
    </td>
    <td class="actions">
      <button type="button" class="btn icon-only" title={i18n.t.app.edit} aria-label="{i18n.t.app.edit}: {user.name}" onclick={() => openEdit(user)}>
        <Pencil size={16} />
      </button>
      {#if user.isActive}
        <button
          type="button"
          class="btn small danger"
          onclick={() => {
            toDeactivate = user;
            confirmOpen = true;
          }}>{i18n.t.users.deactivate}</button
        >
      {:else}
        <button type="button" class="btn small" onclick={() => setActive(user, true)}>{i18n.t.users.activate}</button>
      {/if}
    </td>
  </tr>
{/snippet}

<Sheet bind:open={sheetOpen} title={editing ? i18n.t.users.edit : i18n.t.users.add}>
  <form id="user-form" onsubmit={save}>
    <div class="field">
      <label for="user-email">{i18n.t.users.email}</label>
      <input
        id="user-email"
        type="email"
        required
        maxlength="254"
        readonly={!!editing}
        bind:value={form.email}
        aria-invalid={invalid.has('email')}
        aria-describedby="user-email-hint"
      />
      <p id="user-email-hint" class="hint">{editing ? i18n.t.users.emailLocked : i18n.t.users.addHint}</p>
    </div>
    <div class="field">
      <label for="user-name">{i18n.t.users.name}</label>
      <input id="user-name" required maxlength="120" bind:value={form.name} aria-invalid={invalid.has('name')} />
    </div>
    <fieldset class="field roles">
      <legend>{i18n.t.users.role}</legend>
      {#each ADMIN_ROLES as value (value)}
        <label class={{ role: true, selected: form.role === value }}>
          <input type="radio" name="role" {value} bind:group={form.role} />
          <span>
            <strong>{i18n.t.roles[value]}</strong>
            <span class="muted">{i18n.t.users.roleHints[value]}</span>
          </span>
        </label>
      {/each}
    </fieldset>
  </form>
  {#snippet footer()}
    <button type="button" class="btn" onclick={() => (sheetOpen = false)}>{i18n.t.app.cancel}</button>
    <button type="submit" form="user-form" class="btn primary" disabled={busy}>
      {editing ? i18n.t.app.save : i18n.t.users.add}
    </button>
  {/snippet}
</Sheet>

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
        if (user) await setActive(user, false);
      }}>{i18n.t.users.deactivate}</button
    >
  {/snippet}
</Dialog>

<style>
  .head {
    margin-bottom: 1rem;
  }
  .head h1 {
    margin: 0;
  }
  .actions {
    text-align: right;
    white-space: nowrap;
  }
  .actions .btn + .btn {
    margin-left: 0.35rem;
  }
  @media (max-width: 640px) {
    .email {
      color: var(--muted);
    }
  }
  tr.inactive td {
    color: var(--muted);
  }
  .badge.admin {
    background: var(--primary-soft);
    color: var(--primary-text);
    border-color: transparent;
  }
  input[readonly] {
    background: var(--bg);
    color: var(--muted);
  }
  .roles {
    border: 0;
    padding: 0;
    margin-inline: 0;
    display: grid;
    gap: 0.5rem;
  }
  .roles legend {
    font-weight: 500;
    padding: 0;
    margin-bottom: 0.25rem;
  }
  .role {
    display: flex;
    gap: 0.6rem;
    align-items: flex-start;
    margin: 0;
    padding: 0.6rem 0.75rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    font-weight: 400;
    cursor: pointer;
  }
  .role input {
    margin-top: 0.25rem;
  }
  .role.selected {
    border-color: var(--primary-text);
    background: var(--primary-soft);
  }
  .role span {
    display: grid;
    font-size: 0.9rem;
  }
</style>
