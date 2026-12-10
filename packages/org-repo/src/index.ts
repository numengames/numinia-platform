export { parseOrgRepoEnv, OrgRepoConfigError, type OrgRepoEnv } from './config.js';
export { OrgRepoError, installationToken, type TokenScope } from './github.js';
// The template's contract and its placeholders, for any backend that installs the mould
// (GitHub's below, a forge's in the store): one reading of the contract, never two.
export {
  parseMouldSpec,
  personalize,
  safeTitle,
  stripped,
  type MouldSpec,
  type MouldValues,
} from './mould.js';
export {
  ORGANIZATION_TOPIC,
  PERSONALIZED,
  provisionRepository,
  repositoryNameOf,
  type ProvisionDeps,
  type Provisioned,
} from './provision.js';
