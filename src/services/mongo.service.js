const mongo = require('../mongo');
const {MONGO_CONNECTED} = require('../configs/mongo.config');


async function connectToMongo() {
    if (!MONGO_CONNECTED) return;
    await mongo.connectMongo();
}

// History

async function createHistory(isAvailable, createdAt = undefined) {
    if (!MONGO_CONNECTED) return;
    await mongo.History.create({isAvailable, createdAt})
    console.trace(`Sent to DB -> ${isAvailable}`);
}

async function getLastHistory(before) {
    if (!MONGO_CONNECTED) return undefined;
    const filter = before ? {createdAt: {$lt: before}} : {};
    return await mongo.History.findOne(filter)
        .lean()
        .sort({createdAt: -1})
}

async function getNextHistory(prevDate) {
    if (!MONGO_CONNECTED) return undefined;
    return await mongo.History.findOne(
        {
            createdAt: {
                "$gte": prevDate
            }
        }
    )
        .lean()
        .sort({createdAt: 1});
}

async function findHistoriesAsc(gte, lte) {
    if (!MONGO_CONNECTED) return [];
    return await mongo.History
        .find(
            {
                createdAt: {
                    "$gte": gte,
                    "$lte": lte
                }
            },
            {
                _id: 0,
                __v: 0,
            }
        )
        .lean()
        .sort({createdAt: 1});
}

// GroupMessage

async function setGroupMessage(groupId, messageId) {
    if (!MONGO_CONNECTED) return undefined;
    return await mongo.GroupMessage.findOneAndUpdate(
        {groupId},
        {messageId},
        {
            returnDocument: 'after',
            upsert: true, // By setting this true, it will create if it doesn't exist
            projection: {_id: 0, __v: 0}, // without return _id and __v
        }).lean();
}

async function getGroupMessage(groupId) {
    if (!MONGO_CONNECTED) return undefined;
    const obj = await mongo.GroupMessage.findOne({groupId}).lean();
    return obj?.messageId;
}

module.exports = {
    connectToMongo,
    createHistory,
    getLastHistory,
    getNextHistory,
    findHistoriesAsc,
    setGroupMessage,
    getGroupMessage
}
