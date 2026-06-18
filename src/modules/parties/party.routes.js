const router = require('express').Router();
const { auth, adminOnly } = require('../../shared/middleware/auth');
const { validate, partySchema } = require('../../shared/middleware/validation');
const {
    getParties,
    createParty,
    updateParty,
    getPartyLedger
} = require('./party.controller');

router.get('/', auth, adminOnly, getParties);
router.get('/:id/ledger', auth, adminOnly, getPartyLedger);
router.post('/', auth, adminOnly, validate(partySchema), createParty);
router.put('/:id', auth, adminOnly, validate(partySchema), updateParty);

module.exports = router;
