const { expect } = require('chai');
const sinon = require('sinon');

const User = require('../models/User');
const TutorProfile = require('../models/TutorProfile');
const { searchTutorProfiles } = require('../services/tutorSearchService');

describe('TBA-3 Tutor Search Service Testing', function () {
    afterEach(function () {
        sinon.restore();
    });

    describe('searchTutorProfiles', function () {
        it('should return all tutor profiles when no filters are provided', async function () {
            // Arrange
            const mockProfiles = [
                { _id: '1', description: 'Maths tutor' },
                { _id: '2', description: 'English tutor' }
            ];

            const populateStub = sinon.stub().resolves(mockProfiles);

            sinon.stub(TutorProfile, 'find').returns({
                populate: populateStub
            });

            // Act
            const result = await searchTutorProfiles({});

            // Assert
            expect(result).to.deep.equal(mockProfiles);
            expect(TutorProfile.find.calledOnce).to.be.true;
            expect(TutorProfile.find.calledWith({})).to.be.true;
            expect(populateStub.calledOnceWith('tutor', 'name')).to.be.true;
        });
        it('TBA-34 - should return tutor profiles matching a tutor name', async function () {
            // Arrange
            const mockProfiles = [
                { _id: '1', tutor: { name: 'John Smith' } }
            ];

            const mockUsers = [
                { _id: 'user1' }
            ];

            const profilePopulateStub = sinon.stub().resolves(mockProfiles);
            const nameProfilePopulateStub = sinon.stub().resolves(mockProfiles);

            const profileFindStub = sinon.stub(TutorProfile, 'find')
                .onFirstCall()
                .returns({ populate: profilePopulateStub })
                .onSecondCall()
                .returns({ populate: nameProfilePopulateStub });

            const userSelectStub = sinon.stub().resolves(mockUsers);

            sinon.stub(User, 'find').returns({
                select: userSelectStub
            });

            // Act
            const result = await searchTutorProfiles({
                search: 'John Smith'
            });

            // Assert
            expect(result).to.deep.equal(mockProfiles);

            expect(profileFindStub.calledTwice).to.be.true;

            expect(User.find.calledOnce).to.be.true;

            const userQuery = User.find.firstCall.args[0];

            expect(userQuery.name).to.be.instanceOf(RegExp);
            expect(userQuery.name.source).to.equal('John Smith');
            expect(userQuery.role).to.equal('tutor');
        });
        it('TBA-35 - should return tutor profiles matching the selected subject', async function () {
            // Arrange
            const mockProfiles = [
                { _id: '1', subjects: ['Mathematics'] }
            ];

            const populateStub = sinon.stub().resolves(mockProfiles);

            const findStub = sinon.stub(TutorProfile, 'find').returns({
                populate: populateStub
            });

            // Act
            const result = await searchTutorProfiles({
                subject: 'Mathematics'
            });

            // Assert
            expect(result).to.deep.equal(mockProfiles);

            expect(findStub.calledOnce).to.be.true;

            const query = findStub.firstCall.args[0];

            expect(query.subjects.$in[0]).to.be.instanceOf(RegExp);
            expect(query.subjects.$in[0].source).to.equal('^Mathematics$');
            expect(query.subjects.$in[0].flags).to.include('i');
        });
        it('TBA-36 - should return tutor profiles within the specified hourly rate range', async function () {
            // Arrange
            const mockProfiles = [
                { _id: '1', hourlyRate: 50 },
                { _id: '2', hourlyRate: 75 }
            ];

            const populateStub = sinon.stub().resolves(mockProfiles);

            const findStub = sinon.stub(TutorProfile, 'find').returns({
                populate: populateStub
            });

            // Act
            const result = await searchTutorProfiles({
                minRate: 50,
                maxRate: 75
            });

            // Assert
            expect(result).to.deep.equal(mockProfiles);

            expect(findStub.calledOnce).to.be.true;

            const query = findStub.firstCall.args[0];

            expect(query.hourlyRate.$gte).to.equal(50);
            expect(query.hourlyRate.$lte).to.equal(75);
        });
        it('TBA-37 - should return tutor profiles matching the subject and hourly rate range', async function () {
            // Arrange
            const mockProfiles = [
                { _id: '1', subjects: ['Mathematics'], hourlyRate: 60 }
            ];

            const populateStub = sinon.stub().resolves(mockProfiles);

            const findStub = sinon.stub(TutorProfile, 'find').returns({
                populate: populateStub
            });

            // Act
            const result = await searchTutorProfiles({
                subject: 'Mathematics',
                minRate: 50,
                maxRate: 70
            });

            // Assert
            expect(result).to.deep.equal(mockProfiles);

            expect(findStub.calledOnce).to.be.true;

            const query = findStub.firstCall.args[0];

            expect(query.subjects.$in[0].source).to.equal('^Mathematics$');
            expect(query.hourlyRate.$gte).to.equal(50);
            expect(query.hourlyRate.$lte).to.equal(70);
        });
    });
});