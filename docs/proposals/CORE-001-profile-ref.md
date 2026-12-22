# Proposal: `ProfileReference` for `IdentityVersionDescriptor`

| Поле | Значение |
|---|---|
| Status | **Proposed** — не входит в `UIA-CORE-001 Rev 0.3.3` |
| Issue | `agent-federation/uia#95` |
| Depends On | `UIA-CORE-001 Rev 0.3.3` §3.2, §7.1 |
| Consumer | `agent-federation/.github#78` (Participant Profile v0) |

> Этот документ — предложение. Он не изменяет нормативное содержание `Rev 0.3.3`, не является
> требованием соответствия и не должен реализовываться до решения по `agent-federation/uia#95`.
> Действующая редакция остаётся неизменной и проверяемой как baseline.

## 1. Назначение

`ProfileReference` связывает неизменяемую версию идентичности с декларацией участника
(Participant Profile, `agent-federation/.github#78`) по хешу канонического содержимого.

Профиль остаётся декларацией: он не устанавливает идентичность, не содержит ключей, мандатов или
полномочий, и `ProfileReference` не является Credential, trust signal или источником authority.

## 2. Форма

Предлагаемое необязательное поле `IdentityVersionDescriptor.profile_ref`:

```typescript
interface ProfileReference {
  media_type: string;                  // "application/json"
  canonicalization: "RFC8785-JCS";
  hash: {
    algorithm: "sha256";
    value: string;                     // 64 lowercase hex
  };
  uri?: string;                        // подсказка; MUST NOT be fetched
}
```

Семантика:

- `hash.value` — SHA-256 по каноническому представлению документа профиля в соответствии с
  RFC 8785 (JCS); `canonicalization` фиксирует алгоритм, `media_type` — медиатип документа.
- Профиль извлекается из `home_domain` участника по фиксированному пути
  `/.well-known/agent-federation/profile.json`. `uri`, если присутствует, является
  человекочитаемой подсказкой и MUST NOT использоваться как источник байтов: авторитетным
  является хеш, а не адрес.
- `profile_ref` MUST NOT содержать ключи, идентификаторы участника, утверждения о полномочиях
  или состояние признания.
- В одной версии идентичности MUST быть ровно один источник профиля: либо `profile_ref`, либо
  экспериментальная ссылка `urn:agent-federation:profile:sha256:<hex>` в `declared_protocols`.
  Наличие обоих — ошибка валидации, а не приоритет одного из них.
- Строгая валидация: консьюмер, не реализующий эту ревизию, MUST отклонить дескриптор с
  `profile_ref`, а не игнорировать поле. Молчаливое игнорирование изменило бы проекцию хеша и
  допустило бы расхождение между версиями.

## 3. Хеширование: Projection v1 и Projection v2

`profile_ref`, когда присутствует, MUST входить в неизменяемую проекцию дескриптора (§7.1).
Иначе профиль можно заменить без новой версии идентичности.

- **Projection v1** — восемь полей `Rev 0.3.3` (`id`, `participant_id`, `version_label`,
  `version_scheme`, `declared_protocols`, `public_credentials`, `lineage`, `published_at`).
- **Projection v2** — `Projection v1` плюс `profile_ref`, если поле присутствует.

Правила:

- Claim `DESCRIPTOR_HASH_CONFIRMED` MUST быть привязан к версии проекции; консьюмер MUST NOT
  переиспользовать digest, вычисленный по другой версии проекции.
- Дескриптор без `profile_ref` MUST хешироваться по `Projection v1`; дескриптор с `profile_ref`
  MUST хешироваться по `Projection v2`.
- Digest, вычисленный по `Projection v1`, MUST NOT приниматься как подтверждение
  `Projection v2`, и наоборот.
- Смена версии проекции требует новых known-answer векторов и фиксации в эталонном корпусе
  соответствия; старые векторы остаются действительными для дескрипторов без `profile_ref`.

Descriptor-level known-answer fixture для Projection v2 находится в
`tests/unit/fixtures/projection-v2/` и проверяется proposal-тестом
`tests/unit/projection-v2.proposal.test.ts`. Он фиксирует canonical bytes,
SHA-256 для v2 и ожидаемый SHA-256 для v1, чтобы различие проекций было проверяемым.

## 4. Миграция (в рамках принятия)

- в переходный период консьюмеры MAY принимать обе формы, отображая
  `urn:agent-federation:profile:sha256:<hex>` в
  `{ media_type: "application/json", canonicalization: "RFC8785-JCS",
  hash: { algorithm: "sha256", value: "<hex>" } }`;
- URN-алиас удаляется в следующей major-ревизии с записанным окном устаревания;
- канонизация/hash самого профиля проверяются векторами из `agent-federation/.github#78`
  (minimal, it-start, superagent-agent-federation).

## 5. Открытые вопросы

1. Имя поля: `profile_ref` или общий extension map.
2. Версионирование проекции внутри CORE-001 или перенос изменений дескриптора в CORE-002.
3. Нужен ли `uri` вообще.
4. Кому принадлежит реестр media-type/canonicalization.
