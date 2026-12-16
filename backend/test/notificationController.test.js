const { expect } = require('chai');
const sinon = require('sinon');
const mongoose = require('mongoose');

const Notification = require('../models/Notification');
const { getMyNotifications, markAsRead } = require('../controllers/notificationController');

describe('TBA-66: view and mark notifications', () => {
    let userId;
    let req;
    let res;

    beforeEach(() => {
        userId = new mongoose.Types.ObjectId();

        req = {
            user: { _id: userId },
            params: {}
        };

        res = {
            status: sinon.stub().returnsThis(),
            json: sinon.spy()
        };
    });

    afterEach(() => {
        sinon.restore();
    });

    it('returns only my notifications, newest first', async () => {
        const notifications = [{ _id: new mongoose.Types.ObjectId() }, { _id: new mongoose.Types.ObjectId() }];
        const sortStub = sinon.stub().resolves(notifications);

        const findStub = sinon.stub(Notification, 'find').returns({
            sort: sortStub
        });

        await getMyNotifications(req, res);

        expect(findStub.calledOnce).to.be.true;
        expect(findStub.firstCall.args[0]).to.deep.equal({ recipient: userId });
        expect(sortStub.calledOnce).to.be.true;
        expect(sortStub.firstCall.args[0]).to.deep.equal({ createdAt: -1 });
        expect(res.status.calledWith(200)).to.be.true;
        expect(res.json.calledWith({ notifications })).to.be.true;
    });

    it('returns 500 on a database error when listing notifications', async () => {
        const error = new Error('DB down');
        const sortStub = sinon.stub().rejects(error);

        sinon.stub(Notification, 'find').returns({
            sort: sortStub
        });

        await getMyNotifications(req, res);

        expect(res.status.calledWith(500)).to.be.true;
        expect(res.json.calledWith({ message: 'DB down' })).to.be.true;
    });

    it('marks my own notification as read and returns 200', async () => {
        const notificationId = new mongoose.Types.ObjectId();
        const fakeNotification = {
            _id: notificationId,
            recipient: userId,
            read: false,
            save: sinon.stub().resolves()
        };

        req.params.id = notificationId.toString();

        const findOneStub = sinon.stub(Notification, 'findOne').resolves(fakeNotification);

        await markAsRead(req, res);

        expect(findOneStub.calledOnce).to.be.true;
        expect(findOneStub.firstCall.args[0]).to.deep.equal({
            _id: notificationId.toString(),
            recipient: userId
        });
        expect(fakeNotification.read).to.equal(true);
        expect(fakeNotification.save.calledOnce).to.be.true;
        expect(res.status.calledWith(200)).to.be.true;
        expect(res.json.calledWithMatch({
            message: 'Notification marked as read',
            notification: fakeNotification
        })).to.be.true;
    });

    it('returns 404 when someone else tries to mark a notification as read', async () => {
        const notificationId = new mongoose.Types.ObjectId();

        req.params.id = notificationId.toString();

        const findOneStub = sinon.stub(Notification, 'findOne').resolves(null);

        await markAsRead(req, res);

        expect(findOneStub.calledOnce).to.be.true;
        expect(findOneStub.firstCall.args[0]).to.deep.equal({
            _id: notificationId.toString(),
            recipient: userId
        });
        expect(res.status.calledWith(404)).to.be.true;
        expect(res.json.calledWith({ message: 'Notification not found' })).to.be.true;
    });

    it('returns 404 for a badly formed notification id', async () => {
        req.params.id = 'not-a-valid-id';

        const findOneStub = sinon.stub(Notification, 'findOne').rejects({ name: 'CastError' });

        await markAsRead(req, res);

        expect(findOneStub.calledOnce).to.be.true;
        expect(res.status.calledWith(404)).to.be.true;
        expect(res.json.calledWith({ message: 'Notification not found' })).to.be.true;
    });
});