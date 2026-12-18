const { expect } = require('chai');
const sinon = require('sinon');

const User = require('../models/User');
const TutorProfile = require('../models/TutorProfile');
const { searchTutorProfiles } = require('../services/tutorSearchService');

describe('TBA-3 Tutor Search Service Testing', function () {

    afterEach(function () {
        sinon.restore();
    });

    // General Tutor Search Service Tests
    describe('General Search Functionality', function () {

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

    });

    // TBA-34: Tutor Search Functionality
    describe('TBA-34: Tutor Search Functionality', function () {

        it('should return tutor profiles matching a tutor name', async function () {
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
            expect(userQuery.name.flags).to.include('i');
            expect(userQuery.role).to.equal('tutor');
        });

        it('should return tutor profiles matching a description search', async function () {
            // Arrange
            const mockProfiles = [
                { _id: '1', description: 'Experienced mathematics tutor' }
            ];

            const profilePopulateStub = sinon.stub().resolves(mockProfiles);
            const nameProfilePopulateStub = sinon.stub().resolves([]);

            const profileFindStub = sinon.stub(TutorProfile, 'find')
                .onFirstCall()
                .returns({ populate: profilePopulateStub })
                .onSecondCall()
                .returns({ populate: nameProfilePopulateStub });

            const userSelectStub = sinon.stub().resolves([]);

            sinon.stub(User, 'find').returns({
                select: userSelectStub
            });

            // Act
            const result = await searchTutorProfiles({
                search: 'mathematics'
            });

            // Assert
            expect(result).to.deep.equal(mockProfiles);
            expect(profileFindStub.calledTwice).to.be.true;

            const profileQuery = profileFindStub.firstCall.args[0];

            expect(profileQuery.$and[1].$or[0].description).to.be.instanceOf(RegExp);
            expect(profileQuery.$and[1].$or[0].description.source).to.equal('mathematics');
            expect(profileQuery.$and[1].$or[0].description.flags).to.include('i');
        });

        it('should return tutor profiles matching a subject search', async function () {
            // Arrange
            const mockProfiles = [
                { _id: '1', subjects: ['Mathematics'] }
            ];

            const profilePopulateStub = sinon.stub().resolves(mockProfiles);
            const nameProfilePopulateStub = sinon.stub().resolves([]);

            const profileFindStub = sinon.stub(TutorProfile, 'find')
                .onFirstCall()
                .returns({ populate: profilePopulateStub })
                .onSecondCall()
                .returns({ populate: nameProfilePopulateStub });

            const userSelectStub = sinon.stub().resolves([]);

            sinon.stub(User, 'find').returns({
                select: userSelectStub
            });

            // Act
            const result = await searchTutorProfiles({
                search: 'Mathematics'
            });

            // Assert
            expect(result).to.deep.equal(mockProfiles);

            const profileQuery = profileFindStub.firstCall.args[0];
            const subjectRegex = profileQuery.$and[1].$or[1].subjects;

            expect(subjectRegex).to.be.instanceOf(RegExp);
            expect(subjectRegex.source).to.equal('Mathematics');
            expect(subjectRegex.flags).to.include('i');
        });

        it('should return an empty array when no tutors match the search', async function () {
            // Arrange
            const profilePopulateStub = sinon.stub().resolves([]);
            const nameProfilePopulateStub = sinon.stub().resolves([]);

            sinon.stub(TutorProfile, 'find')
                .onFirstCall()
                .returns({ populate: profilePopulateStub })
                .onSecondCall()
                .returns({ populate: nameProfilePopulateStub });

            const userSelectStub = sinon.stub().resolves([]);

            sinon.stub(User, 'find').returns({
                select: userSelectStub
            });

            // Act
            const result = await searchTutorProfiles({
                search: 'NonexistentTutor'
            });

            // Assert
            expect(result).to.deep.equal([]);
        });

    });

    // TBA-35: Subject Filtering
    describe('TBA-35: Subject Filtering', function () {

        it('should return tutor profiles matching the selected subject', async function () {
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

        it('should match subjects regardless of letter case', async function () {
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
                subject: 'mAtHeMaTiCs'
            });

            // Assert
            expect(result).to.deep.equal(mockProfiles);

            const query = findStub.firstCall.args[0];

            expect(query.subjects.$in[0].flags).to.include('i');
            expect(query.subjects.$in[0].source).to.equal('^mAtHeMaTiCs$');
        });

        it('should return all tutor profiles when the subject filter is empty', async function () {
            // Arrange
            const mockProfiles = [
                { _id: '1', subjects: ['Mathematics'] },
                { _id: '2', subjects: ['English'] }
            ];

            const populateStub = sinon.stub().resolves(mockProfiles);

            const findStub = sinon.stub(TutorProfile, 'find').returns({
                populate: populateStub
            });

            // Act
            const result = await searchTutorProfiles({
                subject: ''
            });

            // Assert
            expect(result).to.deep.equal(mockProfiles);
            expect(findStub.calledWith({})).to.be.true;
        });

        it('should return an empty array when no tutors match the selected subject', async function () {
            // Arrange
            const populateStub = sinon.stub().resolves([]);

            const findStub = sinon.stub(TutorProfile, 'find').returns({
                populate: populateStub
            });

            // Act
            const result = await searchTutorProfiles({
                subject: 'Physics'
            });

            // Assert
            expect(result).to.deep.equal([]);

            const query = findStub.firstCall.args[0];

            expect(query.subjects.$in[0].source).to.equal('^Physics$');
        });

    });

    // TBA-36: Hourly Rate Filtering
    describe('TBA-36: Hourly Rate Filtering', function () {

        it('should return tutor profiles within the specified hourly rate range', async function () {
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

            const query = findStub.firstCall.args[0];

            expect(query.hourlyRate.$gte).to.equal(50);
            expect(query.hourlyRate.$lte).to.equal(75);
        });

        it('should filter tutor profiles using only a minimum hourly rate', async function () {
            // Arrange
            const mockProfiles = [
                { _id: '1', hourlyRate: 60 },
                { _id: '2', hourlyRate: 80 }
            ];

            const populateStub = sinon.stub().resolves(mockProfiles);

            const findStub = sinon.stub(TutorProfile, 'find').returns({
                populate: populateStub
            });

            // Act
            const result = await searchTutorProfiles({
                minRate: 50
            });

            // Assert
            expect(result).to.deep.equal(mockProfiles);

            const query = findStub.firstCall.args[0];

            expect(query.hourlyRate.$gte).to.equal(50);
            expect(query.hourlyRate).not.to.have.property('$lte');
        });

        it('should filter tutor profiles using only a maximum hourly rate', async function () {
            // Arrange
            const mockProfiles = [
                { _id: '1', hourlyRate: 30 },
                { _id: '2', hourlyRate: 50 }
            ];

            const populateStub = sinon.stub().resolves(mockProfiles);

            const findStub = sinon.stub(TutorProfile, 'find').returns({
                populate: populateStub
            });

            // Act
            const result = await searchTutorProfiles({
                maxRate: 60
            });

            // Assert
            expect(result).to.deep.equal(mockProfiles);

            const query = findStub.firstCall.args[0];

            expect(query.hourlyRate.$lte).to.equal(60);
            expect(query.hourlyRate).not.to.have.property('$gte');
        });

        it('should return an empty array when no tutors fall within the hourly rate range', async function () {
            // Arrange
            const populateStub = sinon.stub().resolves([]);

            sinon.stub(TutorProfile, 'find').returns({
                populate: populateStub
            });

            // Act
            const result = await searchTutorProfiles({
                minRate: 100,
                maxRate: 150
            });

            // Assert
            expect(result).to.deep.equal([]);
        });

    });

    // TBA-37: Combined Filtering
    describe('TBA-37: Combined Filtering', function () {

        it('should return tutor profiles matching the subject and hourly rate range', async function () {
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

            const query = findStub.firstCall.args[0];

            expect(query.subjects.$in[0].source).to.equal('^Mathematics$');
            expect(query.hourlyRate.$gte).to.equal(50);
            expect(query.hourlyRate.$lte).to.equal(70);
        });

        it('should combine subject filtering with only a minimum hourly rate', async function () {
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
                minRate: 50
            });

            // Assert
            expect(result).to.deep.equal(mockProfiles);

            const query = findStub.firstCall.args[0];

            expect(query.subjects.$in[0].source).to.equal('^Mathematics$');
            expect(query.hourlyRate.$gte).to.equal(50);
            expect(query.hourlyRate).not.to.have.property('$lte');
        });

        it('should combine subject filtering with only a maximum hourly rate', async function () {
            // Arrange
            const mockProfiles = [
                { _id: '1', subjects: ['Mathematics'], hourlyRate: 40 }
            ];

            const populateStub = sinon.stub().resolves(mockProfiles);

            const findStub = sinon.stub(TutorProfile, 'find').returns({
                populate: populateStub
            });

            // Act
            const result = await searchTutorProfiles({
                subject: 'Mathematics',
                maxRate: 60
            });

            // Assert
            expect(result).to.deep.equal(mockProfiles);

            const query = findStub.firstCall.args[0];

            expect(query.subjects.$in[0].source).to.equal('^Mathematics$');
            expect(query.hourlyRate.$lte).to.equal(60);
            expect(query.hourlyRate).not.to.have.property('$gte');
        });

        it('should return an empty array when combined filters produce no matches', async function () {
            // Arrange
            const populateStub = sinon.stub().resolves([]);

            sinon.stub(TutorProfile, 'find').returns({
                populate: populateStub
            });

            // Act
            const result = await searchTutorProfiles({
                subject: 'Mathematics',
                minRate: 100,
                maxRate: 150
            });

            // Assert
            expect(result).to.deep.equal([]);
        });

    });

});