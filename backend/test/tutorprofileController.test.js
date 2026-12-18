const { expect } = require('chai');
const sinon = require('sinon');

const TutorProfile = require('../models/TutorProfile');
const {
    getTutorProfileById
} = require('../controllers/tutorProfileController');

describe('TBA-38: Viewable Tutor Profiles', function () {

    let req;
    let res;

    beforeEach(function () {
        // Arrange: Set up mock request and response objects
        req = {
            params: {
                id: 'profile123'
            }
        };

        res = {
            status: sinon.stub(),
            json: sinon.stub()
        };

        res.status.returns(res);
    });

    afterEach(function () {
        sinon.restore();
    });

    it('should return a tutor profile successfully using its ID', async function () {
        // Arrange
        const mockProfile = {
            _id: 'profile123',
            description: 'Experienced mathematics tutor',
            subjects: ['Mathematics'],
            hourlyRate: 50,
            tutor: {
                name: 'John Smith'
            }
        };

        const populateStub = sinon.stub().resolves(mockProfile);

        sinon.stub(TutorProfile, 'findById').returns({
            populate: populateStub
        });

        // Act
        await getTutorProfileById(req, res);

        // Assert
        expect(res.status.calledWith(200)).to.be.true;
        expect(res.json.calledOnce).to.be.true;

        const response = res.json.firstCall.args[0];

        expect(response.tutorProfile).to.deep.equal(mockProfile);
        expect(TutorProfile.findById.calledWith('profile123')).to.be.true;
        expect(populateStub.calledOnceWith('tutor', 'name')).to.be.true;
    });

    it('should return 404 when the tutor profile does not exist', async function () {
        // Arrange
        const populateStub = sinon.stub().resolves(null);

        sinon.stub(TutorProfile, 'findById').returns({
            populate: populateStub
        });

        // Act
        await getTutorProfileById(req, res);

        // Assert
        expect(res.status.calledWith(404)).to.be.true;

        expect(res.json.calledWith({
            message: 'Tutor profile not found'
        })).to.be.true;
    });

    it('should return 400 when an invalid tutor profile ID is provided', async function () {
        // Arrange
        const castError = new Error('Invalid ObjectId');
        castError.name = 'CastError';

        const populateStub = sinon.stub().rejects(castError);

        sinon.stub(TutorProfile, 'findById').returns({
            populate: populateStub
        });

        // Act
        await getTutorProfileById(req, res);

        // Assert
        expect(res.status.calledWith(400)).to.be.true;

        expect(res.json.calledWith({
            message: 'Invalid tutor profile ID'
        })).to.be.true;
    });

    it('should return 500 when a database error occurs', async function () {
        // Arrange
        const databaseError = new Error('Database connection failed');

        const populateStub = sinon.stub().rejects(databaseError);

        sinon.stub(TutorProfile, 'findById').returns({
            populate: populateStub
        });

        // Act
        await getTutorProfileById(req, res);

        // Assert
        expect(res.status.calledWith(500)).to.be.true;

        expect(res.json.calledWith({
            message: 'Database connection failed'
        })).to.be.true;
    });

});