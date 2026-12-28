import { Types } from 'mongoose';
import { Project } from '../models/Project';

export async function visibleMessageFilter(userId: Types.ObjectId) {
  const projectIds = await Project.distinct('_id', {
    $or: [{ students: userId }, { faculty: userId }]
  });
  return {
    participants: userId,
    $or: [{ project: null }, { project: { $in: projectIds } }]
  };
}
