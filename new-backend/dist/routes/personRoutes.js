"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const mongoose_1 = require("mongoose");
const zod_1 = require("zod");
const auth_1 = require("../middleware/auth");
const validate_1 = require("../middleware/validate");
const Person_1 = require("../models/Person");
const accountingService_1 = require("../services/accountingService");
const errors_1 = require("../utils/errors");
const response_1 = require("../utils/response");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
const personSchema = zod_1.z.object({
    name: zod_1.z.string().min(1).max(100),
    phone: zod_1.z.string().max(20).optional(),
    email: zod_1.z.string().email().max(120).optional().or(zod_1.z.literal('')),
    notes: zod_1.z.string().max(500).optional(),
});
router.get('/', async (req, res) => {
    const filter = { user_id: req.user._id, is_archived: false };
    if (req.query.search && typeof req.query.search === 'string') {
        const escaped = req.query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        filter.name = { $regex: escaped, $options: 'i' };
    }
    const persons = await Person_1.Person.find(filter).sort({ name: 1 }).lean();
    return (0, response_1.sendSuccess)(res, { persons: persons.map((p) => ({ ...p, id: p._id.toString() })) }, 'Persons retrieved');
});
router.post('/', auth_1.requireVerifiedEmail, (0, validate_1.validateBody)(personSchema), async (req, res) => {
    const normalized = req.body.name.trim().toLowerCase();
    const existing = await Person_1.Person.findOne({ user_id: req.user._id, normalized_name: normalized });
    if (existing) {
        throw new errors_1.AppError(409, 'CONFLICT', 'A counterparty with this name already exists');
    }
    const person = await Person_1.Person.create({
        user_id: req.user._id,
        name: req.body.name.trim(),
        normalized_name: normalized,
        phone: req.body.phone,
        email: req.body.email || undefined,
        notes: req.body.notes,
    });
    return (0, response_1.sendSuccess)(res, { person: { ...person.toObject(), id: person._id.toString() } }, 'Person created', 201);
});
router.get('/:id', async (req, res) => {
    const id = String(req.params.id);
    if (!mongoose_1.Types.ObjectId.isValid(id))
        throw new errors_1.AppError(400, 'BAD_REQUEST', 'Invalid person id');
    const person = await Person_1.Person.findOne({ _id: id, user_id: req.user._id }).lean();
    if (!person)
        throw new errors_1.AppError(404, 'NOT_FOUND', 'Person not found');
    return (0, response_1.sendSuccess)(res, { person: { ...person, id: person._id.toString() } }, 'Person retrieved');
});
router.patch('/:id', auth_1.requireVerifiedEmail, (0, validate_1.validateBody)(personSchema.partial()), async (req, res) => {
    const id = String(req.params.id);
    if (!mongoose_1.Types.ObjectId.isValid(id))
        throw new errors_1.AppError(400, 'BAD_REQUEST', 'Invalid person id');
    const person = await Person_1.Person.findOne({ _id: id, user_id: req.user._id });
    if (!person)
        throw new errors_1.AppError(404, 'NOT_FOUND', 'Person not found');
    if (req.body.name) {
        const normalized = req.body.name.trim().toLowerCase();
        const dup = await Person_1.Person.findOne({ user_id: req.user._id, normalized_name: normalized, _id: { $ne: person._id } });
        if (dup)
            throw new errors_1.AppError(409, 'CONFLICT', 'Another counterparty with this name already exists');
        person.name = req.body.name.trim();
        person.normalized_name = normalized;
    }
    if (req.body.phone !== undefined)
        person.phone = req.body.phone;
    if (req.body.email !== undefined)
        person.email = req.body.email || undefined;
    if (req.body.notes !== undefined)
        person.notes = req.body.notes;
    await person.save();
    return (0, response_1.sendSuccess)(res, { person: { ...person.toObject(), id: person._id.toString() } }, 'Person updated');
});
router.delete('/:id', auth_1.requireVerifiedEmail, async (req, res) => {
    const id = String(req.params.id);
    if (!mongoose_1.Types.ObjectId.isValid(id))
        throw new errors_1.AppError(400, 'BAD_REQUEST', 'Invalid person id');
    const person = await Person_1.Person.findOneAndUpdate({ _id: id, user_id: req.user._id }, { $set: { is_archived: true } }, { new: true });
    if (!person)
        throw new errors_1.AppError(404, 'NOT_FOUND', 'Person not found');
    return (0, response_1.sendSuccess)(res, null, 'Person archived');
});
router.get('/:id/ledger', async (req, res) => {
    const ledger = await (0, accountingService_1.getPersonLedger)(req.user._id, String(req.params.id));
    return (0, response_1.sendSuccess)(res, ledger, 'Person ledger retrieved');
});
exports.default = router;
//# sourceMappingURL=personRoutes.js.map