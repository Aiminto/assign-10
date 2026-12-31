import express, { type Request, type Response } from 'express';

const availabilityRouter = express.Router();

availabilityRouter.get('/', (req: Request, res: Response) => {
  res.send('server is available now');
});

availabilityRouter.get('/events',(req:Request, res: Response)=>{
  res.send({message: "kaka ki koro tumi"})
})

// mount the router on an app

export default availabilityRouter;
