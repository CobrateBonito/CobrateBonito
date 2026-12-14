import { a, defineData, type ClientSchema } from '@aws-amplify/backend';
import { pey } from '../functions/pey/resource';
import { peyWebhook } from '../functions/pey-webhook/resource';
import { closeSignup } from '../functions/close-signup/resource';
import { refreshAccounts } from '../functions/refresh-accounts/resource';
import { register } from '../functions/register/resource';
import { share } from '../functions/share/resource';

const schema = a
  .schema({
    // Where the money lands (a bank account registered in Pey).
    Account: a.model({
      alias: a.string().required(),
      legalName: a.string().required(), // full legal name of the holder
      clabe: a.string().required(),
      entity: a.enum(['PERSON', 'BUSINESS']),
      peyId: a.string(), // Pey bank account id (ULID)
      codiStatus: a.enum(['PENDING', 'PROCESSING', 'ACTIVE', 'ERROR']),
      errorMessage: a.string(),
      registeredAt: a.string(), // ISO time it was sent to Pey; the automatic checks count from here
      lastCheckedAt: a.string(),
    }).authorization((allow) => [allow.owner()]),
    Person: a.model({
      name: a.string().required(),
      tel: a.string().required(), // 10 digits, as Pey requires
      note: a.string(),
      // Places. Every field is optional so people created before this existed keep working:
      // no status means "added by hand" (counts as enrolled and never expires).
      status: a.enum(['PENDING', 'ENROLLED', 'WAITLIST', 'RELEASED']),
      heldOn: a.string(), // ISO date the place was held or last extended
      via: a.enum(['QR', 'MANUAL']),
      helpers: a.string().array(), // 10-digit WhatsApp numbers of whoever helps pay (1 to 3)
      regAt: a.string(), // ISO time of the QR signup
      startMonth: a.string(), // groups with a monthly fee: first month (YYYY-MM) this person pays
      emblem: a.string(), // picture chosen from the bank (src/emblems.ts); unique among people who hold a place
      photo: a.string(), // small JPEG data URL, only when the person agreed (photoConsent)
      photoConsent: a.boolean(),
      projectId: a.id(), // which collection project (taller) they belong to; empty = the collector's first one
      // Whoever helps pay: telephone in `helpers`, and, at the same position, their name and how they are related.
      helperNames: a.string().array(),
      helperRels: a.string().array(),
      sendTo: a.string(), // telephone, among the ones they registered, where codes and receipts should go
      consentShared: a.boolean(), // agreed that the helpers' numbers are shared with the collector
      self: a.boolean(), // the organizer taking part in their own vaquita: marks their share paid without CoDi
      // NFC keychain: a long random code (the only thing the chip holds, inside a web address), and whether it works.
      // Losing the keychain = switch it off; a replacement gets a new code, so the old chip never opens anything again.
      keyCode: a.string(),
      keyOn: a.boolean(),
      keyAt: a.string(), // ISO time the current code was made
      // Declared on purpose: the public signup function creates rows on the collector's behalf and must set the owner.
      owner: a.string(),
    }).secondaryIndexes((i) => [i('tel')]).authorization((allow) => [allow.owner()]),
    // One row per collector: places settings and the signup link.
    Project: a.model({
      name: a.string(),
      open: a.boolean().required(),
      token: a.string().required(), // random, rotatable; lives in the signup QR
      capacity: a.integer().required(), // 0 = places switched off
      holdDays: a.integer().required(),
      // Optional: the usual monthly fee, so a new person can be charged in one tap after approval.
      monthlyConcept: a.string(),
      monthlyAmount: a.float(),
      accountId: a.string(), // account that receives the monthly fee
      // Charge plans (src/plans.ts) as JSON: up to two, each paid once or monthly for N months. Replaces the fields above.
      plansJson: a.string(),
      icon: a.string(), // drawing shown on top of every screen (src/projectIcons.ts); empty = one by order of creation
      // Vaquita (shared expense). Empty on older projects: they keep working as a taller. See src/vaquita.ts.
      vaquitaJson: a.string(),
      // The public signup page lists who already joined only when the organizer turns this on (empty = hidden).
      showNames: a.boolean(),
      // Archived projects leave the main list (and their signup closes); nothing is deleted.
      archived: a.boolean(),
    }).secondaryIndexes((i) => [i('token')]).authorization((allow) => [allow.owner()]),
    // A payment code or receipt (as a small picture) behind a link sent by WhatsApp. The long random token is the secret.
    Share: a.model({
      token: a.string().required(),
      kind: a.enum(['PAY', 'RECEIPT', 'GROUP']),
      title: a.string().required(),
      description: a.string().required(),
      image: a.string().required(), // PNG data URL, about 720x900. GROUP stores the QR of the group page.
      expiresAt: a.string().required(),
      qrExpiresAt: a.string(), // CoDi QR dies 24h after it is created; the link itself can last longer
      revokedAt: a.string(), // ISO time the owner revoked this link; set = the link is dead even before expiresAt.
      // Set from "Más opciones → Enlaces enviados" (src/SentLinks.tsx).
      projectId: a.string(), // GROUP pages read this project's people and charges
      base: a.string(), // the app's own address when the link is short (/p/<token>); empty for the long link
    }).secondaryIndexes((i) => [i('token')]).authorization((allow) => [allow.owner()]),

    // Rate limit counters for the public signup and, since Sprint 3, for the public share page and the Pey actions.
    // Only the functions can touch them (schema-level rule below). A counter belongs to one hour window: `expiresAt`
    // is the end of that window, and a row past its `expiresAt` must be treated as empty, never counted. DynamoDB TTL
    // is NOT enabled by this schema, so expired rows stay in the table until a cleanup exists (see docs/RATE-LIMITS.md).
    RegAttempt: a.model({
      key: a.string().required(),
      count: a.integer().required(),
      expiresAt: a.string(), // ISO time the window ends; a row past this time does not count
    }).identifier(['key'])
      // No row ever gets an owner, so no signed-in person can read these; only the functions (schema-level rule) can.
      .authorization((allow) => [allow.owner()]),
    Charge: a.model({
      personId: a.id().required(),
      personName: a.string().required(),
      tel: a.string().required(),
      accountId: a.id().required(),
      concept: a.string().required(),
      amount: a.float().required(),
      month: a.string().required(), // YYYY-MM
      via: a.enum(['CODI', 'CASH']),
      status: a.enum(['PENDING', 'PAID']),
      transactionId: a.string(), // Pey transaction id
      numRef: a.string(),
      pushTel: a.string(), // number the CoDi request was sent to: the person's own or one of their registered helpers
      paidAt: a.datetime(),
      sentAt: a.datetime(), // when the payment code (QR or CoDi request) was sent; the charge cannot be edited while it is valid
      sentAmount: a.float(), // the amount of the last code sent to Pey: what a payment of that code really is
      correctedAmount: a.float(), // set when a code sent before a correction was paid: the amount the charge had in the app then
      // A second payment for a charge that was already paid (for example CoDi money after cash was written down).
      extraAmount: a.float(),
      extraPaidAt: a.datetime(),
      extraTx: a.string(),
      extraSettledAt: a.datetime(), // the collector said it is solved (money returned or credited)
      cashLog: a.string().array(), // cash payments written down and then removed (JSON, see src/payments.ts); only appended
      confirmsPlace: a.boolean(), // true for the monthly fee: only that payment confirms a place
      projectId: a.id(),
      // Declared on purpose, like Person: the public join function creates charges on the collector's behalf.
      owner: a.string(),
      dueOn: a.string(), // YYYY-MM-DD, for a tanda installment
      period: a.integer(), // 1-based installment; empty on older charges
      qrImage: a.string(), // CoDi QR picture, kept so a refresh does not ask Pey again
      qrLock: a.string(), // short claim while a QR is being created, so two opens don't make two codes
    }).secondaryIndexes((i) => [i('transactionId')]).authorization((allow) => [allow.owner()]),

    // One entry point for everything that talks to Pey.
    peyAction: a
      .mutation()
      .arguments({
        action: a.string().required(), // checkClabe | registerAccount | refreshAccount | requestCodi | requestQr | checkCharge
        id: a.string().required(), // Account id or Charge id (checkClabe: the CLABE itself)
        phone: a.string(), // requestCodi only: which registered number gets the request (default: the person's own)
      })
      .returns(a.string())
      .authorization((allow) => [allow.authenticated()])
      .handler(a.handler.function(pey)),
  })
  .authorization((allow) => [allow.resource(pey), allow.resource(peyWebhook), allow.resource(register), allow.resource(share), allow.resource(closeSignup), allow.resource(refreshAccounts)]);

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: { defaultAuthorizationMode: 'userPool' },
});
