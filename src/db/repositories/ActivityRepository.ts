import { Repository, Between, Like, FindOptionsWhere } from 'typeorm';
import { activityUsageWindow } from '../../types/activityUsage.js';
import { Activity } from '../entities/Activity.js';
import { getAppDataSource } from '../connection.js';
import { IActivityFilter, IActivityStats } from '../../types/index.js';

/**
 * Repository for Activity entity
 */
export class ActivityRepository {
  private get repository(): Repository<Activity> {
    return getAppDataSource().getRepository(Activity);
  }

  /**
   * Create a new activity record
   */
  async create(activity: Omit<Activity, 'id'>): Promise<Activity> {
    const newActivity = this.repository.create(activity);
    return await this.repository.save(newActivity);
  }

  /**
   * Find activity by ID
   */
  async findById(id: string): Promise<Activity | null> {
    return await this.repository.findOne({ where: { id } });
  }

  /**
   * Build where clause from filter
   */
  private buildWhereClause(filter?: IActivityFilter): FindOptionsWhere<Activity> {
    const where: FindOptionsWhere<Activity> = {};

    if (filter?.server) {
      where.server = Like(`%${filter.server}%`);
    }
    if (filter?.tool) {
      where.tool = Like(`%${filter.tool}%`);
    }
    if (filter?.status) {
      where.status = filter.status;
    }
    if (filter?.group) {
      where.group = Like(`%${filter.group}%`);
    }
    if (filter?.username) {
      where.username = Like(`%${filter.username}%`);
    }
    if (filter?.keyId) {
      where.keyId = filter.keyId;
    }
    if (filter?.keyName) {
      where.keyName = Like(`%${filter.keyName}%`);
    }
    if (filter?.startDate && filter?.endDate) {
      where.timestamp = Between(filter.startDate, filter.endDate);
    }

    return where;
  }

  /**
   * Find activities with pagination and filtering
   */
  async findPaginated(
    page: number,
    limit: number,
    filter?: IActivityFilter,
  ): Promise<{ data: Activity[]; total: number }> {
    const skip = (page - 1) * limit;
    const where = this.buildWhereClause(filter);

    const [data, total] = await this.repository.findAndCount({
      where,
      order: { timestamp: 'DESC' },
      skip,
      take: limit,
    });

    return { data, total };
  }

  /**
   * Get activity statistics
   */
  async getStats(filter?: IActivityFilter): Promise<IActivityStats> {
    const { status, ...otherFilters } = filter ?? {};
    const { start, midpoint, end } = activityUsageWindow(new Date());
    // The existing success/error facets cover both statuses even when one is selected.
    const selected = status ? 'activity.status = :selectedStatus' : 'TRUE';
    const before = 'activity.timestamp >= :start AND activity.timestamp < :midpoint';
    const after = 'activity.timestamp >= :midpoint AND activity.timestamp < :end';
    const inWindow = 'activity.timestamp >= :start AND activity.timestamp < :end';
    const aggregate = await this.repository
      .createQueryBuilder('activity')
      .where(this.buildWhereClause(otherFilters))
      .select(`COUNT(*) FILTER (WHERE ${selected})`, 'totalCalls')
      .addSelect("COUNT(*) FILTER (WHERE activity.status = 'success')", 'successCount')
      .addSelect("COUNT(*) FILTER (WHERE activity.status = 'error')", 'errorCount')
      .addSelect(`AVG(activity.duration) FILTER (WHERE ${selected})`, 'avgDuration')
      .addSelect(`COUNT(*) FILTER (WHERE ${selected} AND ${before})`, 'previousWeekCalls')
      .addSelect(`COUNT(*) FILTER (WHERE ${selected} AND ${after})`, 'lastWeekCalls')
      .addSelect(
        `COUNT(DISTINCT activity.server) FILTER (WHERE ${selected} AND ${inWindow})`,
        'activeServers',
      )
      .setParameters({ selectedStatus: status, start, midpoint, end })
      .getRawOne();

    return {
      totalCalls: Number(aggregate.totalCalls),
      successCount: Number(aggregate.successCount),
      errorCount: Number(aggregate.errorCount),
      avgDuration: Math.round(Number(aggregate.avgDuration)),
      usageReview: {
        endExclusive: end.toISOString().slice(0, 10),
        previousWeekCalls: Number(aggregate.previousWeekCalls),
        lastWeekCalls: Number(aggregate.lastWeekCalls),
        activeServers: Number(aggregate.activeServers),
      },
    };
  }

  /**
   * Delete activities older than specified date
   */
  async deleteOlderThan(date: Date): Promise<number> {
    const result = await this.repository
      .createQueryBuilder()
      .delete()
      .where('timestamp < :date', { date })
      .execute();

    return result.affected || 0;
  }

  /**
   * Get distinct values for filter dropdowns
   */
  async getDistinctServers(): Promise<string[]> {
    const result = await this.repository
      .createQueryBuilder('activity')
      .select('DISTINCT activity.server', 'server')
      .orderBy('activity.server', 'ASC')
      .getRawMany();

    return result.map((r) => r.server);
  }

  async getDistinctTools(): Promise<string[]> {
    const result = await this.repository
      .createQueryBuilder('activity')
      .select('DISTINCT activity.tool', 'tool')
      .orderBy('activity.tool', 'ASC')
      .getRawMany();

    return result.map((r) => r.tool);
  }

  async getDistinctGroups(): Promise<string[]> {
    const result = await this.repository
      .createQueryBuilder('activity')
      .select('DISTINCT activity.group_name', 'group')
      .where('activity.group_name IS NOT NULL')
      .orderBy('activity.group_name', 'ASC')
      .getRawMany();

    return result.map((r) => r.group);
  }

  async getDistinctUsernames(): Promise<string[]> {
    const result = await this.repository
      .createQueryBuilder('activity')
      .select('DISTINCT activity.username', 'username')
      .where('activity.username IS NOT NULL')
      .orderBy('activity.username', 'ASC')
      .getRawMany();

    return result.map((r) => r.username);
  }

  async getDistinctKeyNames(): Promise<string[]> {
    const result = await this.repository
      .createQueryBuilder('activity')
      .select('DISTINCT activity.key_name', 'keyName')
      .where('activity.key_name IS NOT NULL')
      .orderBy('activity.key_name', 'ASC')
      .getRawMany();

    return result.map((r) => r.keyName);
  }
}

export default ActivityRepository;
