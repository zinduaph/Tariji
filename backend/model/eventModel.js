import mongoose from "mongoose"

const eventSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    title: {type:String, required:true} ,
  description: {type:String , required:true },
  date: {type:Date, required:true},
  startTime: {type:String, required:true},
  endTime: {type:String, required:true},
  location: {type:String, required:true},
  capacity: {type:Number, required:true},
  image: {type:Array, required:true}
})
const EventModel = mongoose.model('Event',eventSchema);
export default EventModel;